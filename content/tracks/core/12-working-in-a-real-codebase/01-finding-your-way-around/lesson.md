# Finding your way around

> **It's your first week on the team.** Your lead points you at **tally**, a small command-line expense tracker, and says: "Have a look around; there are a couple of issues waiting for you." Nobody will walk you through it. This lesson is about the skill you use more than any other on the job: finding the code that does a particular thing, in a project you did not write.

In this module the editor shows a **file tree** on the left instead of tabs. Folders open and close with a click or the arrow keys, and read-only files are marked. In this lesson the whole of tally is read-only. The only file you edit is `answers.txt`.

## 1. Start with the map

Before you open any code, find out what the project *says* about itself:

- **README.md.** What does the program do? How is it laid out? What conventions does it follow? tally's README has a table that maps each folder to its job. It also states two rules you will see all over the code: amounts are whole cents, and months are written `YYYY-MM`.
- **The folder layout.** In tally everything lives in `tally/`, with one `.hpp` and one `.cpp` per topic: `money`, `date`, `ledger`, `budget`, `csv`, `report`, `commands`. Real projects use the same idea at a larger scale. Look for `src/`, `include/`, `lib/` or `tests/` folders, or one folder per library.
- **The build file.** In a real project this is `CMakeLists.txt`, `meson.build`, a `Makefile` or `BUILD` files. It lists the programs and libraries the project builds, and which sources go into each. tally is small enough that every `.cpp` goes into one program.

Five minutes here saves an hour of wandering. But maps go stale. When the README and the code disagree, the code wins, and fixing the README is a good first pull request.

## 2. Top-down: follow the calls from the entry point

Every program starts somewhere. For a command-line tool that is `main`; for a service it is the request handler; for a library it is the public header. Start there and follow **one** path:

```
main.cpp            main               reads lines from std::cin
tally/commands.cpp    dispatch         picks a command by its first word
                        cmd_add        checks the words of an "add" line
tally/date.cpp            parse_date   "2026-03-02" -> Date
tally/money.cpp           parse_money  "42.50"      -> Money
tally/ledger.cpp          Ledger::add  stores the Entry
```

Write a path like this down while you read it, even on paper. Writing it down is how you remember it.

Ignore everything that is not on your path. `dispatch` has five branches, and when you are following `add` the other four don't matter yet.

## 3. Bottom-up: find who calls a function

Reading downwards answers "what does this do?". Debugging usually asks the opposite: **"who calls this, and with what?"**. The tools for that:

| Tool | How |
|---|---|
| grep | `grep -rn "check(" tally/` lists every line that mentions `check(`, with its file and line number |
| git grep | `git grep -n "check("` does the same, searches only tracked files, and is faster in big repositories |
| IDE | "Find All References" (VS Code, CLion, Visual Studio) understands C++, so it finds `budget.check(...)` but not an unrelated `check` |
| clangd / ctags | the language servers behind those IDE features, also usable from Vim and Emacs |

A text search shows you everything, including comments, other classes' `check` functions and the definition itself. Read each hit and decide; don't just count them. In this course's editor, open each `.cpp` and use **Ctrl+F**.

## 4. Declarations and definitions

`tally/budget.hpp` *declares* `std::vector<Warning> check(const Ledger&, const std::string&) const;`. That is the promise: the name, the parameters and a comment saying what it does. `tally/budget.cpp` *defines* it, and that is where the code that runs lives. When a teammate asks "where does it decide that?", the answer is the definition, `tally/budget.cpp`. Headers are still worth reading first, because their comments tell you what each function promises before you read how it keeps the promise.

(The exceptions are templates and `inline` functions. Their bodies have to be in the header, like everything in `tally/strings.hpp`.)

## 5. Answer like a teammate

When you tell someone where something happens, say it so they can jump straight there: the **full path from the top of the project**, then the function. For example `tally/money.cpp:parse_money`, not "it's in the money stuff". Code review tools, stack traces and compiler errors all use this form, plus a line number.

## Your task

Answer the seven questions in `answers.txt`, one per line, as `file:function`. You may write a member function as `Budget::check` or just `check`.

- **Works:** questions 1 to 4. Each one starts from a command the user types; follow its path down.
- **Robust:** questions 5 to 7. These take more than one step: a helper of a helper, the calculation behind a printed number, and a search for a caller.
- **Clean:** every answer gives the full path from the project root, and names the `.cpp` file that holds the body, not the header.

Run the program (the input box can stay empty, and a demo runs) to see what tally does before you dig in. Running the code you are about to read is the fastest way to know what to look for.
