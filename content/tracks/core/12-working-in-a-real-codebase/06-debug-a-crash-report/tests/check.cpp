// Hidden checks of YOUR beacon/packet.cpp, of how the fix reaches the device loop, and of your answers about the bisect.
// The library is built with AddressSanitizer, so a buffer overflow in your fix stops the program with a report.
#include <cctype>
#include <cstdint>
#include <string>
#include <vector>

#include "beacon/agent.hpp"
#include "beacon/config.hpp"
#include "beacon/packet.hpp"
#include "zth_test.hpp"

using namespace beacon;

namespace {

std::vector<Reading> readings(std::size_t n) {
    std::vector<Reading> out;
    for (std::size_t i = 0; i < n; ++i) out.push_back(Reading{static_cast<std::uint16_t>(i + 1), static_cast<std::int32_t>(200 + i), static_cast<std::uint32_t>(5 * i)});
    return out;
}

std::string lower(std::string s) {
    for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

// The value after "key:" in answers.txt, trimmed ("" when the line is missing).
std::string answer(const std::string& key) {
    const std::string text = ::zth::read_file("answers.txt");
    std::size_t pos = 0;
    while (pos < text.size()) {
        std::size_t eol = text.find('\n', pos);
        if (eol == std::string::npos) eol = text.size();
        std::string line = text.substr(pos, eol - pos);
        pos = eol + 1;
        if (line.empty() || line[0] == '#') continue;
        const std::size_t colon = line.find(':');
        if (colon == std::string::npos || lower(line.substr(0, colon)) != key) continue;
        std::string v = line.substr(colon + 1);
        const std::size_t a = v.find_first_not_of(" \t\r");
        if (a == std::string::npos) return "";
        const std::size_t b = v.find_last_not_of(" \t\r");
        return v.substr(a, b - a + 1);
    }
    return "";
}

std::string code_of(const char* file) { return ::zth::strip_comments_and_literals(::zth::read_file(file)); }

}  // namespace

ZTH_TEST("works", "The packet of a short name is still byte for byte what the server expects") {
    const std::vector<std::uint8_t> expected = {'B', 'C', 1, 2, 'a', 'b', 0, 1, 0, 1, 0, 0, 0, 219, 0, 0, 0, 0, 0xda};
    const std::vector<std::uint8_t> got = encode_packet("ab", {Reading{1, 219, 0}});
    if (got != expected) ::zth::fail("encode_packet(\"ab\", one reading) changed. The wire format is a contract with the server: " + std::to_string(got.size()) + " bytes instead of 19, or other values.");
}

ZTH_TEST("works", "Your fix: the name of device 7 (32 characters) is encoded in full, with no memory error") {
    const std::string name = "furnace-room-07-east-wing-boiler";
    const std::vector<std::uint8_t> bytes = encode_packet(name, readings(4));
    ZTH_EXPECT_EQ(bytes.size(), 4 + name.size() + 2 + 40 + 1);
    const DecodedPacket d = decode_packet(bytes);
    ZTH_EXPECT_TRUE(d.ok);
    ZTH_EXPECT_EQ(d.device, name);
    ZTH_EXPECT_EQ(d.readings.size(), std::size_t{4});
}

ZTH_TEST("works", "Your fix: the device loop sends packets with the config of device 7") {
    const ParsedConfig parsed = parse_config(::zth::read_file("repro.cfg"));
    ZTH_EXPECT_TRUE(parsed.problems.empty());
    FakeTransport transport;
    Agent agent(parsed.config, transport);
    for (std::uint32_t t = 0; t < 40; t += 5) agent.tick(t);
    ZTH_EXPECT_EQ(agent.packets_sent(), std::size_t{2});
    ZTH_EXPECT_EQ(transport.sent.size(), std::size_t{2});
    const DecodedPacket d = decode_packet(transport.sent.at(0));
    ZTH_EXPECT_TRUE(d.ok);
    ZTH_EXPECT_EQ(d.device, std::string("furnace-room-07-east-wing-boiler"));
}

ZTH_TEST("works", "answers.txt: the first bad commit") {
    const std::string a = lower(answer("first-bad-commit"));
    if (a.empty()) {
        ::zth::fail("first-bad-commit is empty in answers.txt. Read the transcript in BISECT.md: the commit that bisect reports last.");
        return;
    }
    if (a.rfind("a52f81e", 0) != 0) ::zth::fail("first-bad-commit is not right. Bisect ends on the first commit it marks bad whose parent is good: look at the last good and the last bad answer in the transcript.");
}

ZTH_TEST("robust", "Names around the old limit of 31 characters, and up to 255, are all encoded in full") {
    for (std::size_t length : {0u, 1u, 31u, 32u, 33u, 40u, 64u, 100u, 255u}) {
        const std::string name(length, 'n');
        const DecodedPacket d = decode_packet(encode_packet(name, readings(2)));
        if (!d.ok || d.device != name) {
            ::zth::fail("A name of " + std::to_string(length) + " characters does not survive encode + decode (got \"" + d.device.substr(0, 40) + "\"). Do not cut the name: the server expects all of it.");
            return;
        }
    }
}

ZTH_TEST("robust", "Packets with many or no readings, and negative values, round-trip exactly") {
    for (std::size_t n : {0u, 1u, 7u, 300u}) {
        const std::vector<Reading> in = readings(n);
        const DecodedPacket d = decode_packet(encode_packet("a-name-of-some-length-over-thirty-one-chars", in));
        ZTH_EXPECT_TRUE(d.ok);
        ZTH_EXPECT_EQ(d.readings.size(), n);
        for (std::size_t i = 0; i < d.readings.size() && i < in.size(); ++i)
            ZTH_EXPECT_TRUE(d.readings[i].sensor == in[i].sensor && d.readings[i].tenths == in[i].tenths && d.readings[i].t == in[i].t);
    }
    const DecodedPacket cold = decode_packet(encode_packet("cold", {Reading{9, -215, 120}}));
    ZTH_EXPECT_TRUE(cold.ok);
    if (!cold.readings.empty()) ZTH_EXPECT_EQ(cold.readings[0].tenths, -215);
}

ZTH_TEST("robust", "A name of 256 bytes is still refused with an empty packet, and a corrupt packet is refused when decoding") {
    ZTH_EXPECT_TRUE(encode_packet(std::string(256, 'x'), readings(1)).empty());
    std::vector<std::uint8_t> bytes = encode_packet("a-long-name-of-more-than-thirty-one-characters", readings(2));
    ZTH_EXPECT_TRUE(decode_packet(bytes).ok);
    bytes.back() ^= 0x55;
    ZTH_EXPECT_FALSE(decode_packet(bytes).ok);
    bytes.back() ^= 0x55;
    bytes.pop_back();
    ZTH_EXPECT_FALSE(decode_packet(bytes).ok);
}

ZTH_TEST("robust", "answers.txt: how many builds bisect needs for 1000 commits, and the file the culprit commit changed") {
    const std::string builds = answer("bisect-builds-for-1000-commits");
    if (builds != "10") ::zth::fail("bisect-builds-for-1000-commits should be 10: every build halves the range, and 2 to the power of 10 is 1024, enough for 1000 commits.");
    const std::string file = lower(answer("culprit-file"));
    if (file.find("config") == std::string::npos) ::zth::fail("culprit-file: the first bad commit raised the longest allowed name from 31 to 64 characters. Which file holds that limit?");
}

ZTH_TEST("clean", "The size of the packet comes from the name itself, not from a number written in the code") {
    const std::string code = code_of("beacon/packet.cpp");
    for (const char* magic : {"31", "32", "33", "64"}) {
        if (!::zth::find_word(code, magic).empty())
            ::zth::fail(std::string("beacon/packet.cpp still has the number ") + magic + ". The buffer must be as big as what is written into it, whatever the name is: compute it from device.size(), once.");
    }
}

ZTH_TEST("clean", "A buffer that is allocated is also released (no leak)") {
    const std::string code = code_of("beacon/packet.cpp");
    const auto news = ::zth::find_word(code, "new");
    if (!news.empty() && ::zth::find_word(code, "delete").empty())
        ::zth::fail("beacon/packet.cpp allocates with new but never calls delete: the buffer leaks.");
}
