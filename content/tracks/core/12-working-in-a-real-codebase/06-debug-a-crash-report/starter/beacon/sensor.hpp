#pragma once

#include <cstdint>

#include "beacon/types.hpp"

namespace beacon {

// A pretend temperature sensor for tests and demos: the same seed always gives the same readings, around 21.0 degrees.
class FakeSensor {
public:
    FakeSensor(std::uint16_t id, std::uint32_t seed) : id_(id), state_(seed) {}

    Reading sample(std::uint32_t t) {
        state_ = state_ * 1664525u + 1013904223u;  // a small linear congruential generator
        const std::int32_t wobble = static_cast<std::int32_t>((state_ >> 16) % 21u) - 10;  // -10..+10 tenths
        return Reading{id_, 210 + wobble, t};
    }

private:
    std::uint16_t id_;
    std::uint32_t state_;
};

}  // namespace beacon
