#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "beacon/types.hpp"

namespace beacon {

// The wire format. The server parses exactly these bytes, so a change here is a change to the contract. All numbers are big-endian.
//
//   offset  size  what
//   0       2     magic: 'B' 'C'
//   2       1     version: 1
//   3       1     name length N (0..255)
//   4       N     device name (not zero terminated)
//   4+N     2     number of readings R
//   6+N     10*R  readings: sensor (2), tenths (4, signed), t (4)
//   6+N+10R 1     checksum: the XOR of every byte before it
//
// Returns the packet, or an EMPTY vector if it cannot be encoded: a name longer than 255 bytes, or more than 65535 readings.
std::vector<std::uint8_t> encode_packet(const std::string& device, const std::vector<Reading>& readings);

struct DecodedPacket {
    bool ok = false;  // false: truncated, wrong magic or version, or a bad checksum
    std::string device;
    std::vector<Reading> readings;
};

DecodedPacket decode_packet(const std::vector<std::uint8_t>& bytes);

}  // namespace beacon
