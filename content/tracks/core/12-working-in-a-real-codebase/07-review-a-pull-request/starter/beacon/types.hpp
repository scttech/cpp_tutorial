#pragma once

#include <cstdint>

namespace beacon {

// One sample from a sensor. `tenths` is the value in tenths of a unit (215 means 21.5 degrees); `t` is seconds since boot.
struct Reading {
    std::uint16_t sensor;
    std::int32_t tenths;
    std::uint32_t t;
};

}  // namespace beacon
