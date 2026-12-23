# Functions

```cpp
int add(int a, int b) {
    return a + b;
}
```

A function has a return type, a name, a parameter list, and a body. A function must be **declared before it is
used**. If you need to call a function that is defined further down, put a declaration (a *prototype*) above:

```cpp
int add(int a, int b);   // declaration: "this exists"
// ... code that calls add() ...
int add(int a, int b) { return a + b; }   // definition
```

## How this lesson works

You will write five small functions, **one step at a time**. Each step teaches one idea and then asks for one function,
which lives in its **own file** (`mean.cpp`, `median.cpp`, …): the editor shows only the file or files of the step you are
on. Open the steps in any order; the first one you have not finished is opened for you.

**Run Tests** checks everything, but the results lead with the step you are on, so a function you have not reached yet
(it still returns a placeholder) never gets in the way.

<!-- step: mean -->

## Passing arguments: copy, reference, `const&`

By default arguments are **copied**. That is cheap for an `int`, but for a `std::vector` or `std::string` it copies
every element, silently:

```cpp
double mean(std::vector<double> v);            // copies the whole vector on every call
void   fill(std::vector<double>& v);           // reference: can modify the caller's vector
double mean(const std::vector<double>& v);     // const reference: no copy, and read-only
```

Rules of thumb for parameters:
- small, cheap types (`int`, `double`, `char`, pointers): pass by value;
- large types you only read: `const T&`;
- things you intend to modify for the caller: `T&` (and make that obvious in the name).

### Your task

Implement `mean` in `mean.cpp`, keeping the signature exactly as shown. (`stats.hpp`, read-only, is where `mean` is
declared; `main.cpp` includes it so it can call your function.)

| Function | Behavior |
|---|---|
| `double mean(const std::vector<double>&)` | Arithmetic mean. `0.0` for an empty vector. |

<!-- step: median -->

## A read-only parameter that you still need sorted

`median` takes its vector as `const&`. That is not just a polite request: **the compiler enforces it**. Inside the function
the parameter is read-only, so `values.push_back(1)`, `values[0] = 5` or `std::sort(values.begin(), values.end())` all
fail to compile ("passing `const` ... discards qualifiers"). Callers can rely on this: handing your data to a `const&`
parameter is safe. (A `const_cast` can strip the `const` and let the code compile, but a function that does that has broken
its promise, and it is undefined behaviour if the caller's object was really `const`. Treat `const&` as binding.)

But finding the middle value needs the values **in order**, and you cannot sort something that is `const`. The way out is
to make your own copy *on purpose*, inside the function, and sort that. The copy is a deliberate choice here, unlike the
silent copies of the last step.

### Your task
Implement `median` in `median.cpp`.

| Function | Behavior |
|---|---|
| `double median(const std::vector<double>&)` | The middle value; for an even count, the average of the two middle values. `0.0` for an empty vector. **Must not modify the caller's vector** (that is why it takes `const&`: you will need a sorted *copy* inside). |

<!-- step: mode -->

## Counting, and breaking a tie

`mode` is the most frequent value. Nothing new about functions here: it is practice with parameters and with a standard
container (a `std::map<int, int>` from a value to how often it occurs iterates in ascending key order, which helps with
the tie-break).

### Your task

Implement `mode` in `mode.cpp`.

| Function | Behavior |
|---|---|
| `int mode(const std::vector<int>&)` | The most frequent value. On a tie, the **smallest** of the tied values. `0` for an empty vector. |

<!-- step: repeat -->

## Default arguments

```cpp
std::string greet(const std::string& name, const std::string& punct = "!");
greet("Ada");        // "Ada!"
greet("Ada", "?");   // "Ada?"
```

Defaults go on the **declaration** (usually in a header) and are filled in **at the call site**, using whatever
declaration the caller can see. They are only allowed on trailing parameters.

### Your task

Implement `repeat` in `repeat.cpp`.

| Function | Behavior |
|---|---|
| `std::string repeat(const std::string& s, int times = 2, const std::string& sep = "")` | `s` repeated `times` times with `sep` *between* copies (not after the last). `times <= 0` gives `""`. |

The body goes in `repeat.cpp`. The defaults are already on the declaration in `repeat.hpp` (try changing one and run
the tests; try repeating one in `repeat.cpp` and read the error). `main.cpp`, read-only, calls `repeat` with one, two and
three arguments, so the defaults show in the program output as well.

<!-- step: overloading -->

## Overloading

Several functions may share a name if their **signatures** differ. A function's signature is its name plus its
parameter types, so `kind_of(int)` and `kind_of(double)` are two different functions. The compiler picks the best match:

```cpp
std::string kind_of(int)    { return "int"; }
std::string kind_of(double) { return "double"; }

kind_of(3);      // "int"
kind_of(3.0);    // "double"
kind_of('a');    // "int"    (char is *promoted* to int: that is a better match than converting to double)
kind_of(3.0f);   // "double" (float is promoted to double)
```

Return type alone cannot distinguish overloads, because the return type is **not** part of the signature: the compiler
chooses the function from the call's arguments, before it considers what the result will be used for.

If you know Java or C#, this is the "method signature". C++ calls a function inside a class a *member function* rather
than a method (you will write some in module 3), but the idea is the same: name plus parameter types. For a member
function the signature also includes `const`, so `size() const` and `size()` can be overloaded.

### Your task

Write both overloads in `kind_of.cpp`.

| Function | Behavior |
|---|---|
| `std::string kind_of(int)` and `std::string kind_of(double)` | Overloads returning `"int"` and `"double"`. |
