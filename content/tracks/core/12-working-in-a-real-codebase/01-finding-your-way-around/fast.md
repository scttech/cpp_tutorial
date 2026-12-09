# Fast path: navigating a C++ codebase

- **Read the map first:** README, folder layout, and the build file (`CMakeLists.txt` lists every target and its sources). The build file is the only map the compiler also uses, so it can't be out of date.
- **Top-down** from the entry point (`main`, the request handler, the public header) to answer "what does this do?". **Bottom-up** with `git grep -n "name("` or the IDE's *Find All References* to answer "who calls this?".
- **Headers declare, `.cpp` files define.** Templates, `inline`, `constexpr` and class bodies written in the class are the exceptions; their code is in the header.
- **C++ makes text search noisy:** overloads, `operator()`, macros, virtual calls and calls through `std::function` hide the real callee. A language server (clangd, which needs a `compile_commands.json` from CMake's `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`) resolves those properly.
- **Point at code as `path/from/root.cpp:function` (or `:line`).** It is what stack traces, compiler errors and review tools use.
- The answers in this lesson are `file:function` lines in `answers.txt`. Works checks questions 1 to 4, Robust checks 5 to 7, and Clean wants full `.cpp` paths.
