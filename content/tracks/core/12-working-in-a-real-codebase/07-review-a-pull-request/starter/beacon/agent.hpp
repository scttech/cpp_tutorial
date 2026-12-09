#pragma once

#include <cstddef>
#include <cstdint>

#include "beacon/config.hpp"
#include "beacon/ring.hpp"
#include "beacon/sensor.hpp"
#include "beacon/transport.hpp"

namespace beacon {

// The device loop, one step at a time: sample, remember, and send a packet when a batch is ready.
class Agent {
public:
    Agent(const Config& config, Transport& transport, std::uint32_t seed = 1)
        : config_(config), transport_(transport), sensor_(1, seed), ring_(static_cast<std::size_t>(config.batch_size)) {}

    // Takes one reading at time `t` (seconds since boot). Sends a packet when `batch_size` readings are waiting.
    void tick(std::uint32_t t);

    std::size_t pending() const { return ring_.size(); }
    std::size_t packets_sent() const { return packets_sent_; }

private:
    Config config_;
    Transport& transport_;
    FakeSensor sensor_;
    ReadingRing ring_;
    std::size_t packets_sent_ = 0;
};

}  // namespace beacon
