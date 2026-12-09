// MUTANT: the new test encodes the long name but never checks the packet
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

// INC-731
TEST(Packet, ALongNameDoesNotCrash_Inc731) { encode_packet("furnace-room-07-east-wing-boiler", readings(4)); }
