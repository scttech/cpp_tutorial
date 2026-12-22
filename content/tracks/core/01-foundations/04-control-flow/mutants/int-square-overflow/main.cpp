// MUTANT: squares an int (i * i) once i > 46340: signed overflow is undefined behaviour, so the sanitizer stops the Robust overflow test.
#include <string>
#include <vector>

std::string fizzbuzz(int n) {
    if (n % 15 == 0) return "FizzBuzz";
    if (n % 3 == 0) return "Fizz";
    if (n % 5 == 0) return "Buzz";
    return std::to_string(n);
}
std::string day_type(int d) {
    switch (d) {
        case 1: case 2: case 3: case 4: case 5: return "weekday";
        case 6: case 7: return "weekend";
        default: return "invalid";
    }
}
std::vector<int> primes_up_to(int n) {
    std::vector<int> out;
    if (n < 2) return out;
    std::vector<bool> comp(n + 1, false);
    for (int i = 2; i <= n; ++i) {
        if (comp[i]) continue;
        out.push_back(i);
        for (int j = i * i; j > 0 && j <= n; j += i) comp[j] = true;
    }
    return out;
}
