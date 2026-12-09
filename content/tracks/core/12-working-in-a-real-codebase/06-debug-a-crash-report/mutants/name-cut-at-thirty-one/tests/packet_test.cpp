#include <gtest/gtest.h>

#include <cstdint>
#include <string>
#include <vector>

#include "beacon/packet.hpp"

using namespace beacon;

namespace {

std::vector<Reading> readings(std::size_t n) {
    std::vector<Reading> out;
    for (std::size_t i = 0; i < n; ++i) out.push_back(Reading{1, static_cast<std::int32_t>(200 + i), static_cast<std::uint32_t>(5 * i)});
    return out;
}

}  // namespace

TEST(Packet, AShortNameIsEncodedAsTheServerExpects) {
    const std::vector<std::uint8_t> bytes = encode_packet("ab", {Reading{1, 219, 0}});
    // magic, version, name length, "ab", one reading, then the XOR of everything before it (0xda).
    const std::vector<std::uint8_t> expected = {'B', 'C', 1, 2, 'a', 'b', 0, 1, 0, 1, 0, 0, 0, 219, 0, 0, 0, 0, 0xda};
    EXPECT_EQ(bytes, expected);
}

TEST(Packet, WhatIsEncodedCanBeDecoded) {
    const DecodedPacket d = decode_packet(encode_packet("hallway-03", readings(4)));
    ASSERT_TRUE(d.ok);
    EXPECT_EQ(d.device, "hallway-03");
    EXPECT_EQ(d.readings.size(), 4u);
}

TEST(Packet, ANameOverTwoFiftyFiveBytesCannotBeEncoded) { EXPECT_TRUE(encode_packet(std::string(256, 'x'), readings(1)).empty()); }

// INC-731: device 7 is called "furnace-room-07-east-wing-boiler" (32 characters). The size of the buffer was worked out for
// at most 31, so the 32nd character was written past its end.
TEST(Packet, ANameOfThirtyTwoCharactersIsEncodedInFull_Inc731) {
    const std::string name = "furnace-room-07-east-wing-boiler";
    ASSERT_EQ(name.size(), 32u);
    const std::vector<std::uint8_t> bytes = encode_packet(name, readings(4));
    EXPECT_EQ(bytes.size(), 4 + 32 + 2 + 4 * 10 + 1u);
    const DecodedPacket d = decode_packet(bytes);
    ASSERT_TRUE(d.ok);
    EXPECT_EQ(d.device, name);
    EXPECT_EQ(d.readings.size(), 4u);
}

// The boundaries around the old limit of 31, and the longest name the config allows (64) and the longest the format holds (255).
TEST(Packet, NamesAroundTheOldLimitAreEncodedInFull) {
    for (std::size_t length : {0u, 1u, 30u, 31u, 32u, 33u, 64u, 255u}) {
        const std::string name(length, 'n');
        const DecodedPacket d = decode_packet(encode_packet(name, readings(3)));
        ASSERT_TRUE(d.ok) << "name of " << length << " characters";
        EXPECT_EQ(d.device, name) << "name of " << length << " characters";
        EXPECT_EQ(d.readings.size(), 3u);
    }
}

TEST(Packet, NegativeValuesSurviveTheRoundTrip) {
    const DecodedPacket d = decode_packet(encode_packet("cold-room", {Reading{9, -215, 120}}));
    ASSERT_TRUE(d.ok);
    ASSERT_EQ(d.readings.size(), 1u);
    EXPECT_EQ(d.readings[0].tenths, -215);
    EXPECT_EQ(d.readings[0].sensor, 9);
    EXPECT_EQ(d.readings[0].t, 120u);
}
