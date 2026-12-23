#include "stats.hpp"

// Two overloads: the compiler picks one from the argument's type.
std::string kind_of(int) {
    return "?";  // TODO
}
std::string kind_of(double) {
    return "?";  // TODO
}
