#pragma once

#include <cstdint>
#include <vector>

namespace beacon {

// Where packets go. The real one talks to the network; tests use FakeTransport.
class Transport {
public:
    virtual ~Transport() = default;
    // true: the server took the packet.
    virtual bool send(const std::vector<std::uint8_t>& packet) = 0;
};

// Remembers what it was given. Never fails.
class FakeTransport : public Transport {
public:
    bool send(const std::vector<std::uint8_t>& packet) override {
        sent.push_back(packet);
        return true;
    }
    std::vector<std::vector<std::uint8_t>> sent;
};

}  // namespace beacon
