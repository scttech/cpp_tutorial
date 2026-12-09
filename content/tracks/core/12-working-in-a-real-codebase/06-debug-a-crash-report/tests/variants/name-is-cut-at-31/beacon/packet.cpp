#include "beacon/packet.hpp"

#include <cstddef>

namespace beacon {

namespace {

constexpr std::size_t kMaxNameField = 31;  // device names are at most 31 characters (BCN-12)
constexpr std::size_t kHeaderBytes = 4;    // magic (2), version, name length
constexpr std::size_t kReadingBytes = 10;

// How many bytes the name takes in the packet.
std::size_t name_bytes(const std::string& name) { return name.size() < kMaxNameField ? name.size() : kMaxNameField; }

// The size of the whole packet, so the buffer can be allocated once.
std::size_t packet_size(const std::string& device, std::size_t reading_count) {
    return kHeaderBytes + name_bytes(device) + 2 + reading_count * kReadingBytes + 1;
}

void put16(std::uint8_t*& p, std::uint16_t v) {
    *p++ = static_cast<std::uint8_t>(v >> 8);
    *p++ = static_cast<std::uint8_t>(v);
}

void put32(std::uint8_t*& p, std::uint32_t v) {
    *p++ = static_cast<std::uint8_t>(v >> 24);
    *p++ = static_cast<std::uint8_t>(v >> 16);
    *p++ = static_cast<std::uint8_t>(v >> 8);
    *p++ = static_cast<std::uint8_t>(v);
}

void put_name(std::uint8_t*& p, const std::string& name) {
    const std::size_t n = name_bytes(name);
    *p++ = static_cast<std::uint8_t>(n);
    for (std::size_t i = 0; i < n; ++i) *p++ = static_cast<std::uint8_t>(name[i]);
}

std::uint8_t xor_of(const std::uint8_t* begin, const std::uint8_t* end) {
    std::uint8_t x = 0;
    for (const std::uint8_t* q = begin; q != end; ++q) x ^= *q;
    return x;
}

}  // namespace

std::vector<std::uint8_t> encode_packet(const std::string& device, const std::vector<Reading>& readings) {
    if (device.size() > 255 || readings.size() > 65535) return {};

    std::uint8_t* const buffer = new std::uint8_t[packet_size(device, readings.size())];
    std::uint8_t* p = buffer;
    *p++ = 'B';
    *p++ = 'C';
    *p++ = 1;
    put_name(p, device);
    put16(p, static_cast<std::uint16_t>(readings.size()));
    for (const Reading& r : readings) {
        put16(p, r.sensor);
        put32(p, static_cast<std::uint32_t>(r.tenths));
        put32(p, r.t);
    }
    *p = xor_of(buffer, p);
    ++p;

    std::vector<std::uint8_t> packet(buffer, p);
    delete[] buffer;
    return packet;
}

DecodedPacket decode_packet(const std::vector<std::uint8_t>& bytes) {
    DecodedPacket out;
    const std::size_t n = bytes.size();
    if (n < kHeaderBytes + 2 + 1 || bytes[0] != 'B' || bytes[1] != 'C' || bytes[2] != 1) return out;
    const std::size_t name_len = bytes[3];
    if (n < kHeaderBytes + name_len + 2 + 1) return out;
    const std::size_t count_at = kHeaderBytes + name_len;
    const std::size_t count = (static_cast<std::size_t>(bytes[count_at]) << 8) | bytes[count_at + 1];
    if (n != count_at + 2 + count * kReadingBytes + 1) return out;
    if (xor_of(bytes.data(), bytes.data() + n - 1) != bytes[n - 1]) return out;

    out.device.assign(bytes.begin() + kHeaderBytes, bytes.begin() + kHeaderBytes + name_len);
    const std::uint8_t* q = bytes.data() + count_at + 2;
    auto get16 = [&q]() {
        const std::uint16_t v = static_cast<std::uint16_t>((q[0] << 8) | q[1]);
        q += 2;
        return v;
    };
    auto get32 = [&q]() {
        const std::uint32_t v = (static_cast<std::uint32_t>(q[0]) << 24) | (static_cast<std::uint32_t>(q[1]) << 16) |
                                (static_cast<std::uint32_t>(q[2]) << 8) | q[3];
        q += 4;
        return v;
    };
    for (std::size_t i = 0; i < count; ++i) {
        Reading r{};
        r.sensor = get16();
        r.tenths = static_cast<std::int32_t>(get32());
        r.t = get32();
        out.readings.push_back(r);
    }
    out.ok = true;
    return out;
}

}  // namespace beacon
