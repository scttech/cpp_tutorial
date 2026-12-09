#include "beacon/agent.hpp"

#include "beacon/packet.hpp"

namespace beacon {

void Agent::tick(std::uint32_t t) {
    ring_.push(sensor_.sample(t));
    if (ring_.size() < static_cast<std::size_t>(config_.batch_size)) return;
    const std::vector<std::uint8_t> packet = encode_packet(config_.name, ring_.drain());
    if (!packet.empty() && transport_.send(packet)) ++packets_sent_;
}

}  // namespace beacon
