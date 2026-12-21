import { refs } from "./standards.ts";
import type { Detector, Objective, PatternRule, RuleRef, Severity, Topic } from "./types.ts";

// The rule catalog: one entry per hazard. Titles, explanations and fixes are our own wording. The ids point at the official
// rules; they were written from the published numbering and need a review by someone who holds the licensed documents
// (see README, "Limits"). Ids marked with ~ are related (same hazard, not the same check) rather than an exact match.

const tidy = (...c: string[]): Detector[] => c.map((check) => ({ tool: "clang-tidy", check }));
const cppcheck = (...c: string[]): Detector[] => c.map((check) => ({ tool: "cppcheck", check }));

interface Def {
  id: string;
  title: string;
  why: string;
  fix: string;
  severity: Severity;
  objective: Objective;
  cwe?: number[];
  cert?: string[];
  cpp23?: string[];
  autosar?: string[];
  c?: string[];
  cpp08?: string[];
  detect?: Detector[];
  patterns?: PatternRule[];
}

function t(d: Def): Topic {
  const r: Topic["refs"] = {};
  const put = (k: keyof Topic["refs"], ids?: string[]) => {
    if (ids?.length) r[k] = refs(...ids) as RuleRef[];
  };
  put("cert", d.cert);
  put("misra-cpp-2023", d.cpp23);
  put("autosar", d.autosar);
  put("misra-c", d.c);
  put("misra-cpp-2008", d.cpp08);
  return { id: d.id, title: d.title, why: d.why, fix: d.fix, severity: d.severity, cwe: d.cwe ?? [], refs: r, detect: d.detect ?? [], patterns: d.patterns ?? [], objective: d.objective };
}

export const TOPICS: readonly Topic[] = [
  // ---- memory safety ----------------------------------------------------------------------------------------------------
  t({
    id: "buffer-overflow", title: "Write or read outside a buffer",
    why: "An index or length reaches past the end of an array, string or container. The program reads secrets, corrupts neighbouring data or lets an attacker run code.",
    fix: "Keep the size next to the data: use std::array, std::vector or std::string, check an index against size() before using it, and prefer .at() where an exception is acceptable.",
    severity: "high", objective: "f", cwe: [787, 125, 121, 122, 120, 119],
    cert: ["ARR30-C", "ARR38-C", "STR31-C", "CTR50-CPP"], cpp23: ["8.7.1", "~0.3.2"], autosar: ["A5-2-5", "~A27-0-2"], c: ["18.1", "21.17"], cpp08: ["5-0-16", "~5-0-15"],
    detect: [
      ...cppcheck("arrayIndexOutOfBounds", "arrayIndexOutOfBoundsCond", "bufferAccessOutOfBounds", "negativeIndex", "pointerOutOfBounds", "stlOutOfBounds", "negativeContainerIndex", "containerOutOfBounds"),
      ...tidy("clang-analyzer-unix.cstring.BadSizeArg", "cppcoreguidelines-pro-bounds-constant-array-index"),
    ],
  }),
  t({
    id: "unbounded-copy", title: "Copy with no size limit (strcpy, strcat, sprintf)",
    why: "These functions copy until they find a terminating zero, with no idea how big the destination is. Longer input overflows the buffer.",
    fix: "Use std::string, or a bounded call such as snprintf with sizeof(buffer), and check that the result was not truncated.",
    severity: "high", objective: "d", cwe: [120, 787, 121, 122, 676],
    cert: ["STR31-C", "STR50-CPP", "ARR38-C"], cpp23: ["21.2.2"], autosar: ["A18-0-1", "A27-0-4"], c: ["21.17", "~21.6"], cpp08: ["~18-0-5"],
    detect: tidy("clang-analyzer-security.insecureAPI.strcpy"),
    patterns: [{ re: /\b(?:strcpy|strcat|sprintf|vsprintf|stpcpy|wcscpy|wcscat)\s*\(/ }],
  }),
  t({
    id: "gets", title: "gets() cannot be used safely",
    why: "gets() reads a line with no limit on its length, so any input can overflow the buffer. It was removed from C11 and C++14.",
    fix: "Use std::getline into a std::string, or fgets with the buffer size.",
    severity: "high", objective: "d", cwe: [242, 120, 787],
    cert: ["MSC24-C", "STR31-C"], cpp23: ["~21.2.2"], autosar: ["~A18-0-1"], c: ["~21.6"], cpp08: ["~18-0-5"],
    detect: tidy("clang-analyzer-security.insecureAPI.gets"),
    patterns: [{ re: /\bgets\s*\(/ }],
  }),
  t({
    id: "scanf-string", title: "Reading a string with %s and no width",
    why: "scanf with a bare %s stores as many characters as the input has. A long word overflows the destination.",
    fix: "Give the field a width one less than the buffer (\"%63s\" for char[64]), or read into a std::string with std::cin.",
    severity: "high", objective: "d", cwe: [120, 787, 134],
    cert: ["FIO47-C", "STR31-C"], cpp23: ["~30.0.1"], autosar: ["~A27-0-4"], c: ["~21.6"], cpp08: ["~27-0-1"],
    patterns: [{ re: /\b(?:f?scanf|sscanf)\s*\([^;]*"[^"]*%s/, text: true }],
  }),
  t({
    id: "use-after-free", title: "Using memory after it was freed or its owner went away",
    why: "A pointer, reference or iterator outlives what it points at. Reading or writing through it touches memory that may now belong to something else.",
    fix: "Let one owner (std::unique_ptr, a container, a local) control the lifetime, and never keep a raw pointer or iterator past a change that can invalidate it.",
    severity: "high", objective: "f", cwe: [416, 562],
    cert: ["MEM50-CPP", "MEM30-C", "EXP54-CPP", "CTR51-CPP"], cpp23: ["6.8.1", "6.8.2"], autosar: ["~A7-5-1"], c: ["18.6", "~22.2"], cpp08: ["7-5-1", "7-5-2"],
    detect: [
      ...tidy("clang-analyzer-cplusplus.NewDelete", "clang-analyzer-cplusplus.InnerPointer", "clang-analyzer-core.StackAddressEscape", "bugprone-dangling-handle"),
      ...cppcheck("deallocuse", "danglingLifetime", "returnDanglingLifetime", "danglingTemporaryLifetime", "danglingReference", "returnReference", "returnTempReference", "invalidContainer", "invalidContainerLoop", "invalidLifetime", "autoVariables"),
    ],
  }),
  t({
    id: "double-free", title: "Freeing the same memory twice",
    why: "A second free corrupts the allocator's bookkeeping, which an attacker can turn into a write to a chosen address.",
    fix: "Give each block one owner and release it through that owner only. Smart pointers and containers do this for you.",
    severity: "high", objective: "f", cwe: [415],
    cert: ["MEM51-CPP", "MEM31-C"], c: ["22.2"],
    detect: cppcheck("doubleFree"),
  }),
  t({
    id: "mismatched-dealloc", title: "Releasing memory the wrong way",
    why: "Memory from new[] must go back with delete[], from new with delete, from malloc with free. Mixing them is undefined behaviour.",
    fix: "Avoid raw new/delete: use std::vector, std::make_unique<T[]>, or std::make_unique<T>.",
    severity: "high", objective: "f", cwe: [762, 590],
    cert: ["MEM51-CPP", "MEM34-C", "EXP51-CPP"], autosar: ["A18-5-3"], c: ["22.2"],
    detect: [...tidy("clang-analyzer-unix.MismatchedDeallocator"), ...cppcheck("mismatchAllocDealloc", "autovarInvalidDeallocation")],
  }),
  t({
    id: "memory-leak", title: "Memory, a file or a handle is never released",
    why: "An early return, an exception or a forgotten delete leaves the resource held. Long-running programs run out of memory or handles.",
    fix: "Wrap the resource in an owner that releases it by itself (std::unique_ptr, std::vector, std::fstream, your own RAII class).",
    severity: "medium", objective: "f", cwe: [401, 404, 772, 775],
    cert: ["MEM51-CPP", "FIO51-CPP", "ERR57-CPP", "MEM31-C", "FIO42-C"], cpp23: ["21.6.2"], autosar: ["A18-5-2", "~A18-5-1"], c: ["22.1"], cpp08: ["~18-4-1"],
    detect: [
      ...tidy("clang-analyzer-cplusplus.NewDeleteLeaks", "clang-analyzer-unix.Malloc"),
      ...cppcheck("memleak", "resourceLeak", "leakReturnValNotUsed", "leakNoVarFunctionCall", "publicAllocationError", "memleakOnRealloc", "unusedAllocatedMemory"),
    ],
  }),
  t({
    id: "null-deref", title: "Possible use of a null pointer",
    why: "Dereferencing a pointer that can be null crashes the program, and in some systems is exploitable.",
    fix: "Check the pointer before using it, or pass a reference when null makes no sense.",
    severity: "high", objective: "f", cwe: [476],
    cert: ["EXP34-C", "~STR51-CPP"], cpp23: ["~0.3.2"], autosar: ["A5-3-2"], c: ["~1.3"],
    detect: [
      ...tidy("clang-analyzer-core.NullDereference", "clang-analyzer-core.CallAndMessage", "clang-analyzer-core.NonNullParamChecker"),
      ...cppcheck("nullPointer", "nullPointerRedundantCheck", "nullPointerArithmetic", "nullPointerArithmeticRedundantCheck", "nullPointerDefaultArg"),
    ],
  }),
  t({
    id: "uninitialized", title: "Reading a value before it was set",
    why: "A variable that was never given a value holds whatever was in memory. Results are unpredictable and may leak old data.",
    fix: "Initialise every variable where you declare it, and every member in the constructor's initialiser list.",
    severity: "high", objective: "f", cwe: [457, 665, 908],
    cert: ["EXP53-CPP", "EXP33-C"], cpp23: ["11.6.2"], autosar: ["A8-5-0"], c: ["9.1"], cpp08: ["8-5-1"],
    detect: [
      ...tidy("clang-analyzer-core.uninitialized.Assign", "clang-analyzer-core.uninitialized.Branch", "clang-analyzer-core.uninitialized.UndefReturn", "clang-analyzer-core.uninitialized.ArraySubscript", "clang-analyzer-core.uninitialized.CapturedBlockVariable", "clang-analyzer-core.UndefinedBinaryOperatorResult", "cppcoreguidelines-init-variables"),
      ...cppcheck("uninitvar", "uninitdata", "uninitStructMember"),
    ],
  }),
  t({
    id: "uninit-member", title: "Constructor leaves a member uninitialised",
    why: "A member the constructor never sets holds garbage, and every function that reads it inherits the problem.",
    fix: "Initialise every member in the member initialiser list or with a default member initialiser (int count = 0;).",
    severity: "medium", objective: "f", cwe: [457, 665],
    cert: ["EXP53-CPP"], autosar: ["A12-6-1", "~A12-1-1"], cpp08: ["~8-5-1"],
    detect: [
      ...tidy("cppcoreguidelines-pro-type-member-init", "cppcoreguidelines-prefer-member-initializer"),
      ...cppcheck("uninitMemberVar", "uninitMemberVarPrivate", "uninitDerivedMemberVar", "uninitDerivedMemberVarPrivate"),
    ],
  }),
  t({
    id: "use-after-move", title: "Using an object after it was moved from",
    why: "A moved-from object is left valid but unspecified. Reading it as if it still held its old value gives wrong results.",
    fix: "After std::move, only assign to the object or destroy it. Do not read it again.",
    severity: "medium", objective: "f", cwe: [416, 758],
    cert: ["EXP63-CPP"], autosar: ["A12-8-3"],
    detect: tidy("bugprone-use-after-move", "clang-analyzer-cplusplus.Move"),
  }),
  t({
    id: "bad-sizeof", title: "sizeof applied to the wrong thing",
    why: "sizeof on a pointer gives the pointer's size, not the data's, so buffer sizes and loop counts come out wrong.",
    fix: "Use the container's size(), or std::size(array) on a real array.",
    severity: "medium", objective: "f", cwe: [467, 131],
    cert: ["ARR01-C", "~ARR38-C"], cpp23: ["~8.7.1"], autosar: ["~A5-2-5"],
    detect: [...tidy("bugprone-sizeof-expression", "bugprone-sizeof-container", "bugprone-suspicious-memset-usage"), ...cppcheck("pointerSize", "sizeofwithnumericparameter", "sizeofwithsilentarraypointer", "sizeofDivisionMemfunc")],
  }),
  t({
    id: "dynamic-alloc-c", title: "C memory functions (malloc, calloc, realloc, free)",
    why: "They return untyped memory, never run constructors or destructors, and leave you to match every allocation with a release by hand.",
    fix: "Use std::vector, std::string or std::make_unique. If you must allocate by hand, wrap it in a class that owns it.",
    severity: "medium", objective: "d", cwe: [401, 416, 415],
    cert: ["MEM34-C", "~MEM51-CPP"], cpp23: ["21.6.2", "~21.6.1"], autosar: ["A18-5-1"], c: ["21.3", "~Dir 4.12"], cpp08: ["18-4-1"],
    detect: tidy("cppcoreguidelines-no-malloc", "cppcoreguidelines-owning-memory"),
    patterns: [{ re: /\b(?:malloc|calloc|realloc|free|alloca)\s*\(/ }],
  }),
  t({
    id: "raw-new-delete", title: "Raw new and delete",
    why: "Every new needs exactly one matching delete on every path, including when an exception is thrown. That is easy to get wrong.",
    fix: "Use std::make_unique / std::make_shared, or a container. Let objects clean up after themselves.",
    severity: "low", objective: "d", cwe: [401, 415, 416],
    cert: ["MEM51-CPP"], cpp23: ["21.6.2", "~21.6.1"], autosar: ["A18-5-2"], cpp08: ["~18-4-1"],
    patterns: [{ re: /(?<![\w.>])new\s+(?!\()[A-Za-z_]/ }, { re: /(?<![\w.>])delete\s*(?:\[\s*\])?\s*[A-Za-z_(*]/ }],
  }),
  t({
    id: "allocation-unchecked", title: "Allocation failure is not handled",
    why: "new(std::nothrow) and malloc return null when memory runs out. Using the result unchecked crashes at the worst moment.",
    fix: "Check the result before use, or use plain new and handle std::bad_alloc where you can recover.",
    severity: "medium", objective: "f", cwe: [252, 476, 690],
    cert: ["MEM52-CPP", "MEM32-C", "~ERR33-C"], c: ["~17.7"],
    patterns: [{ re: /\bnew\s*\(\s*std::nothrow\s*\)/ }],
  }),
  // ---- integers and conversions -----------------------------------------------------------------------------------------
  t({
    id: "integer-overflow", title: "Arithmetic can overflow or shift out of range",
    why: "Signed overflow is undefined behaviour; unsigned arithmetic silently wraps. Either can make a size or index wrong, then lead to a buffer overflow.",
    fix: "Check ranges before the operation, use a wider type, and keep shift counts below the type's width.",
    severity: "high", objective: "f", cwe: [190, 191, 128, 192, 193],
    cert: ["INT32-C", "INT30-C", "INT34-C"], autosar: ["A4-7-1"], c: ["12.2", "~1.3"], cpp08: ["~5-19-1"],
    detect: [
      ...tidy("bugprone-implicit-widening-of-multiplication-result", "bugprone-too-small-loop-variable", "clang-analyzer-core.BitwiseShift"),
      ...cppcheck("integerOverflow", "shiftTooManyBits", "shiftTooManyBitsSigned", "shiftNegative", "shiftNegativeLHS", "truncLongCastAssignment", "truncLongCastReturn"),
    ],
  }),
  t({
    id: "narrowing-conversion", title: "Conversion that can lose data or change sign",
    why: "Squeezing a wide or signed value into a narrower or unsigned type drops bits or flips the sign. A negative length becomes enormous.",
    fix: "Use the right type from the start, or convert explicitly with static_cast after checking the value fits (or use braces: int x{value}).",
    severity: "medium", objective: "f", cwe: [681, 197, 195, 192],
    cert: ["INT31-C", "~INT30-C"], autosar: ["A4-7-1"], c: ["10.3", "~10.4"], cpp08: ["~5-0-3", "~5-0-4"],
    detect: [
      ...tidy("bugprone-narrowing-conversions", "cppcoreguidelines-narrowing-conversions", "bugprone-signed-char-misuse", "bugprone-misplaced-widening-cast", "bugprone-integer-division"),
      ...cppcheck("signConversion"),
    ],
  }),
  t({
    id: "division-by-zero", title: "Division or remainder by zero",
    why: "Dividing an integer by zero is undefined behaviour and usually crashes the program.",
    fix: "Check the divisor first and handle the zero case explicitly.",
    severity: "high", objective: "f", cwe: [369],
    cert: ["INT33-C"], autosar: ["A5-6-1"], c: ["~1.3"],
    detect: [...tidy("clang-analyzer-core.DivideZero"), ...cppcheck("zerodiv", "zerodivcond")],
  }),
  t({
    id: "float-equality", title: "Comparing floating-point numbers with == or !=",
    why: "Floating-point results carry tiny rounding errors, so values you expect to be equal often are not.",
    fix: "Compare with a tolerance (std::abs(a - b) <= eps) chosen for your data.",
    severity: "low", objective: "f", cwe: [1077],
    autosar: ["M6-2-2"], cpp08: ["6-2-2"],
    patterns: [{ re: /(?:[=!]=\s*[+-]?\d*\.\d+(?:[eE][+-]?\d+)?[fFlL]?(?![\w.]))|(?:(?<![\w.])\d*\.\d+(?:[eE][+-]?\d+)?[fFlL]?\s*[=!]=)/, message: "A floating-point value is compared with == or !=" }],
  }),
  t({
    id: "float-loop-counter", title: "Floating-point loop counter",
    why: "Adding 0.1 repeatedly never lands exactly on a limit, so the loop runs one time too many or too few.",
    fix: "Count with an integer and compute the floating-point value from it.",
    severity: "low", objective: "f", cwe: [1077],
    cert: ["FLP30-C"], autosar: ["~M6-5-1"], c: ["14.1"], cpp08: ["6-5-1"],
    detect: tidy("clang-analyzer-security.FloatLoopCounter", "cert-flp30-c"),
  }),
  // ---- input, injection, secrets ----------------------------------------------------------------------------------------
  t({
    id: "format-string", title: "Format string comes from a variable",
    why: "If the text passed as the format can contain %, anyone who controls it can read or overwrite memory.",
    fix: "Use a literal format: printf(\"%s\", text), or use std::cout / std::format.",
    severity: "high", objective: "d", cwe: [134],
    cert: ["FIO30-C", "FIO47-C"], cpp23: ["~30.0.1"], c: ["~21.6"], cpp08: ["~27-0-1"],
    patterns: [{ re: /(?<![\w.])printf\s*\(\s*[A-Za-z_][\w.\->\[\]]*\s*\)/ }, { re: /\bfprintf\s*\(\s*[A-Za-z_]\w*\s*,\s*[A-Za-z_][\w.\->\[\]]*\s*\)/ }],
  }),
  t({
    id: "command-injection", title: "Running a shell command",
    why: "system() and popen() hand a string to the shell. If any part came from a user, they can run their own commands.",
    fix: "Avoid the shell: call the API you need directly. If you must launch a program, use an exec-family call with a fixed argument list and validate every argument.",
    severity: "high", objective: "d", cwe: [78, 77],
    cert: ["ENV33-C", "~STR02-C"], cpp23: ["21.2.3"], c: ["21.21"], cpp08: ["18-0-3"],
    patterns: [{ re: /(?<![\w.])(?:std::)?(?:system|popen)\s*\(/ }, { re: /\b(?:execl|execlp|execle|execv|execvp|execvpe)\s*\(/ }],
  }),
  t({
    id: "weak-random", title: "rand() is not random enough",
    why: "rand() is a small, predictable generator, and it is not thread-safe. Tokens, keys or session ids made from it can be guessed.",
    fix: "Use <random>: std::mt19937 seeded from std::random_device for games and simulation. For secrets, use the operating system's cryptographic generator.",
    severity: "medium", objective: "d", cwe: [338, 330, 337],
    cert: ["MSC50-CPP", "MSC51-CPP", "MSC30-C", "MSC32-C"], autosar: ["A26-5-1", "A26-5-2"], c: ["21.24"],
    detect: tidy("cert-msc30-c", "cert-msc50-cpp", "clang-analyzer-security.insecureAPI.rand"),
    patterns: [{ re: /(?<![\w.])(?:std::)?(?:rand|srand|random|srandom|drand48|lrand48|rand_r)\s*\(/ }],
  }),
  t({
    id: "unchecked-string-conversion", title: "atoi and friends hide errors",
    why: "atoi/atol/atof return 0 for bad input and cannot tell it apart from a real 0. Overflow is undefined behaviour.",
    fix: "Use std::from_chars, std::stoi inside a try block, or strtol and check errno and the end pointer.",
    severity: "medium", objective: "d", cwe: [20, 190, 252],
    cert: ["ERR34-C", "~ERR33-C"], cpp23: ["21.2.1"], autosar: ["A18-0-2"], c: ["21.7"], cpp08: ["18-0-2"],
    detect: tidy("cert-err34-c"),
    patterns: [{ re: /(?<![\w.])(?:std::)?(?:atoi|atol|atoll|atof)\s*\(/ }],
  }),
  t({
    id: "hardcoded-secret", title: "Password or key written into the source",
    why: "Anyone with the source, the binary or the repository history can read it, and changing it means shipping a new build.",
    fix: "Read secrets at run time from the environment, a protected file or a secret store. Never commit them.",
    severity: "high", objective: "d", cwe: [798, 259, 321],
    cert: ["MSC41-C"],
    patterns: [{ re: /\b\w*(?:password|passwd|pwd|secret|api_?key|auth_?token|private_?key)\w*\s*(?:\[\s*\w*\s*\])?\s*(?:=|\{)\s*"[^"\n]{3,}"/i, text: true }],
  }),
  t({
    id: "temp-file", title: "Predictable temporary file name",
    why: "tmpnam/tempnam/mktemp give a name before the file exists. Someone else can create it first, or link it to a file you did not mean to touch.",
    fix: "Use mkstemp, or std::filesystem with a directory you control and an unpredictable name.",
    severity: "medium", objective: "d", cwe: [377, 367],
    cert: ["FIO21-C"],
    patterns: [{ re: /(?<![\w.])(?:tmpnam|tempnam|mktemp)\s*\(/ }],
  }),
  t({
    id: "unchecked-return", title: "Return value is ignored",
    why: "A function that can fail tells you so through its result. Ignoring it means the program carries on as if it had worked.",
    fix: "Check the result and handle failure, or cast to void when ignoring it is deliberate.",
    severity: "medium", objective: "f", cwe: [252, 253],
    cert: ["ERR33-C", "~ERR51-CPP"], cpp23: ["0.1.2"], autosar: ["A0-1-2", "M0-3-2"], c: ["17.7"], cpp08: ["0-1-7", "0-3-2"],
    detect: [...tidy("bugprone-unused-return-value", "cert-err33-c", "clang-analyzer-unix.API"), ...cppcheck("ignoredReturnValue")],
  }),
  // ---- language hazards -------------------------------------------------------------------------------------------------
  t({
    id: "c-style-cast", title: "C-style cast",
    why: "(T)x silently picks the most dangerous conversion it can, including dropping const or reinterpreting bytes. It is also hard to search for.",
    fix: "Use static_cast for ordinary conversions. If a stronger cast is truly needed, say so with const_cast or reinterpret_cast so a reviewer sees it.",
    severity: "low", objective: "d", cwe: [704],
    cpp23: ["8.2.2"], autosar: ["A5-2-2"], cpp08: ["5-2-4"],
    detect: [...tidy("cppcoreguidelines-pro-type-cstyle-cast"), ...cppcheck("cstyleCast")],
    patterns: [{ re: /(?<!\b(?:sizeof|alignof|decltype|typeid|operator)\s*)(?<![\w>)\]])\(\s*(?:(?:const|unsigned|signed|long|short|volatile)\s+)*(?:int|long|short|char|float|double|bool|size_t|ptrdiff_t|u?int(?:8|16|32|64)_t|intptr_t|uintptr_t|[A-Za-z_]\w*(?:::\w+)*\s*\*+)\s*\**\s*\)\s*[A-Za-z_(*&\-0-9]/ }],
  }),
  t({
    id: "reinterpret-cast", title: "reinterpret_cast",
    why: "It tells the compiler to treat bytes as a different type. Reading through the result usually breaks aliasing and alignment rules.",
    fix: "Use a value conversion, std::memcpy or std::bit_cast between trivially copyable types, or a virtual function instead of a cast.",
    severity: "medium", objective: "d", cwe: [843, 704],
    cpp23: ["8.2.5"], autosar: ["A5-2-4"], c: ["~11.3"], cpp08: ["~5-2-7", "~5-2-9"],
    detect: tidy("cppcoreguidelines-pro-type-reinterpret-cast"),
    patterns: [{ re: /\breinterpret_cast\s*</ }],
  }),
  t({
    id: "const-cast", title: "Casting const away",
    why: "Writing to an object that was declared const is undefined behaviour, and the compiler may have placed it in read-only memory.",
    fix: "Make the function take a non-const parameter, or redesign so the object is not const where it is changed.",
    severity: "medium", objective: "d", cwe: [704],
    cert: ["EXP55-CPP"], cpp23: ["8.2.3"], autosar: ["A5-2-3"], c: ["11.8"], cpp08: ["5-2-5"],
    detect: tidy("cppcoreguidelines-pro-type-const-cast"),
    patterns: [{ re: /\bconst_cast\s*</ }],
  }),
  t({
    id: "goto", title: "goto",
    why: "goto jumps make the flow of control hard to follow and to verify, and can skip initialisation or cleanup.",
    fix: "Use loops, early return, break/continue, or RAII for cleanup.",
    severity: "low", objective: "c",
    cpp23: ["9.6.1"], autosar: ["A6-6-1"], c: ["15.1"], cpp08: ["6-6-1", "6-6-2"],
    detect: tidy("cppcoreguidelines-avoid-goto"),
    patterns: [{ re: /\bgoto\s+[A-Za-z_]\w*\s*;/ }],
  }),
  t({
    id: "setjmp-longjmp", title: "setjmp and longjmp",
    why: "longjmp skips destructors, so objects are never cleaned up. That is undefined behaviour in C++ for non-trivial types.",
    fix: "Use exceptions or an error return value.",
    severity: "medium", objective: "c",
    cert: ["ERR52-CPP"], cpp23: ["21.10.2"], c: ["21.4"], cpp08: ["17-0-5"],
    patterns: [{ re: /\b(?:setjmp|longjmp|sigsetjmp|siglongjmp)\s*\(/ }],
  }),
  t({
    id: "varargs", title: "C-style variable arguments (...)",
    why: "The compiler cannot check the types or the number of arguments, so a mismatch reads garbage from the stack.",
    fix: "Use a variadic template, std::initializer_list, or overloads.",
    severity: "medium", objective: "d", cwe: [686, 628],
    cert: ["DCL50-CPP"], cpp23: ["21.10.1"], autosar: ["A8-4-1"], c: ["17.1"], cpp08: ["8-4-1"],
    detect: tidy("cppcoreguidelines-pro-type-vararg", "cert-dcl50-cpp"),
    patterns: [{ re: /,\s*\.\.\.\s*\)/ }],
  }),
  t({
    id: "union", title: "union",
    why: "Reading a union member other than the one last written is undefined in C++, and nothing records which member is active.",
    fix: "Use std::variant, which remembers its active type.",
    severity: "low", objective: "d", cwe: [843],
    autosar: ["A9-5-1"], c: ["19.2"], cpp08: ["9-5-1"],
    detect: tidy("cppcoreguidelines-pro-type-union-access"),
    patterns: [{ re: /\bunion\s+[A-Za-z_]?\w*\s*\{/ }],
  }),
  t({
    id: "recursion", title: "Function calls itself",
    why: "Recursion uses stack in proportion to the input. A deep or hostile input overflows the stack, and the worst-case stack use cannot be shown.",
    fix: "Rewrite as a loop with an explicit stack or queue, or prove and enforce a depth limit.",
    severity: "low", objective: "f", cwe: [674, 400],
    cpp23: ["8.2.10"], autosar: ["A7-5-2"], c: ["17.2"], cpp08: ["7-5-4"],
    detect: tidy("misc-no-recursion"),
  }),
  t({
    id: "function-macro", title: "Function-like macro",
    why: "Macros do text substitution with no types and no scope, so arguments can be evaluated twice and precedence surprises creep in.",
    fix: "Use an inline or constexpr function, or a template.",
    severity: "low", objective: "d",
    cert: ["PRE00-C", "~PRE31-C"], cpp23: ["19.0.2"], autosar: ["~A16-0-1"], c: ["~Dir 4.9", "~20.7"], cpp08: ["16-0-4"],
    detect: tidy("bugprone-macro-parentheses", "bugprone-multiple-statement-macro", "cppcoreguidelines-macro-usage"),
    patterns: [{ re: /^[ \t]*#[ \t]*define[ \t]+[A-Za-z_]\w*\(/m }],
  }),
  t({
    id: "bounded-copy-pitfall", title: "strncpy and strncat do not guarantee a terminating zero",
    why: "If the source is as long as the limit, strncpy leaves the destination without a terminator, and later string functions run off the end.",
    fix: "Use std::string, or snprintf, or terminate the buffer yourself after the call.",
    severity: "low", objective: "d", cwe: [170, 193],
    cert: ["STR32-C"], cpp23: ["21.2.2"], autosar: ["A18-0-1", "A27-0-4"], c: ["21.17"],
    detect: tidy("bugprone-not-null-terminated-result"),
    patterns: [{ re: /(?<![\w.])(?:std::)?(?:strncpy|strncat|wcsncpy|wcsncat)\s*\(/ }],
  }),
  t({
    id: "unsafe-signal-handler", title: "Unsafe work in a signal handler",
    why: "A handler can run in the middle of anything. Calling malloc, printf or touching shared data from it can deadlock or corrupt state.",
    fix: "In the handler, only set a volatile std::sig_atomic_t flag (or a lock-free atomic) and return. Do the work in the main loop.",
    severity: "medium", objective: "f", cwe: [479, 364],
    cert: ["MSC54-CPP", "SIG30-C"], cpp23: ["21.10.3"], autosar: ["M18-7-1"], c: ["21.5"], cpp08: ["18-7-1"],
    detect: tidy("bugprone-signal-handler", "cert-sig30-c", "cert-msc54-cpp"),
  }),
  // ---- classes, exceptions, concurrency ---------------------------------------------------------------------------------
  t({
    id: "non-virtual-destructor", title: "Deleting through a base class without a virtual destructor",
    why: "Only the base part is destroyed, so the derived part's cleanup never runs. That is undefined behaviour and leaks resources.",
    fix: "Declare the base destructor virtual (or protected and non-virtual if nobody deletes through the base).",
    severity: "high", objective: "f", cwe: [1079, 401],
    cert: ["OOP52-CPP"], autosar: ["A12-4-1"],
    detect: [...tidy("cppcoreguidelines-virtual-class-destructor"), ...cppcheck("virtualDestructor")],
  }),
  t({
    id: "virtual-in-ctor", title: "Virtual call inside a constructor or destructor",
    why: "During construction the object is still the base class, so the call does not reach the derived override you meant.",
    fix: "Call a non-virtual helper, or finish setup in a factory function after construction.",
    severity: "medium", objective: "f",
    cert: ["OOP50-CPP"], cpp23: ["15.1.1"], cpp08: ["12-1-1"],
    detect: tidy("clang-analyzer-optin.cplusplus.VirtualCall"),
  }),
  t({
    id: "slicing", title: "Object slicing",
    why: "Copying a derived object into a base object throws away the derived part, and virtual calls on the copy behave like the base.",
    fix: "Pass and store polymorphic objects by pointer or reference (or smart pointer), and delete the copy operations on the base.",
    severity: "medium", objective: "f",
    cert: ["OOP51-CPP"], autosar: ["A12-8-6"],
    detect: tidy("cppcoreguidelines-slicing"),
  }),
  t({
    id: "self-assignment", title: "Copy assignment breaks when assigning an object to itself",
    why: "If x = x frees the old data before copying, the copy reads freed memory.",
    fix: "Use copy-and-swap, or check this != &other before freeing.",
    severity: "medium", objective: "f", cwe: [416],
    cert: ["OOP54-CPP"], cpp23: ["15.8.1"],
    detect: tidy("bugprone-unhandled-self-assignment", "cert-oop54-cpp", "clang-analyzer-cplusplus.SelfAssignment"),
  }),
  t({
    id: "special-members", title: "Copy and move operations declared inconsistently",
    why: "A class that manages a resource but keeps the compiler's default copy shares one pointer between two owners, which ends in a double free.",
    fix: "Follow the rule of zero (let members manage themselves) or the rule of five (declare all five, or delete them).",
    severity: "medium", objective: "f", cwe: [415, 416],
    autosar: ["A12-0-1"],
    detect: tidy("cppcoreguidelines-special-member-functions"),
  }),
  t({
    id: "exception-escape", title: "Exception can leave a destructor or noexcept function",
    why: "An exception that escapes a destructor (or a noexcept function) calls std::terminate and ends the program, often while another exception is unwinding.",
    fix: "Catch and handle everything inside destructors and noexcept functions.",
    severity: "medium", objective: "f", cwe: [248, 755],
    cert: ["DCL57-CPP"], cpp23: ["~18.4.1"], autosar: ["A15-5-1"], cpp08: ["15-5-1"],
    detect: [...tidy("bugprone-exception-escape"), ...cppcheck("exceptThrowInDestructor", "exceptDeallocThrow")],
  }),
  t({
    id: "catch-by-value", title: "Catching an exception by value or by pointer",
    why: "Catching a derived exception by value slices it and loses the message. A pointer leaves open who deletes it.",
    fix: "Throw by value and catch by (const) reference.",
    severity: "low", objective: "d",
    cert: ["ERR61-CPP"], autosar: ["A15-3-5"], cpp08: ["15-3-5"],
    detect: [...tidy("misc-throw-by-value-catch-by-reference", "cert-err61-cpp"), ...cppcheck("catchExceptionByValue")],
  }),
  t({
    id: "empty-catch", title: "Exception swallowed by an empty handler",
    why: "An error that is caught and ignored lets the program continue in a state nobody checked.",
    fix: "Handle it, log it and rethrow, or let it propagate. If ignoring is deliberate, say why in a comment.",
    severity: "low", objective: "f", cwe: [390, 391],
    detect: tidy("bugprone-empty-catch"),
    patterns: [{ re: /\bcatch\s*\([^)]*\)\s*\{\s*\}/ }],
  }),
  t({
    id: "lock-misuse", title: "Lock object that is destroyed immediately",
    why: "A lock_guard created without a name is destroyed at the end of the statement, so it protects nothing.",
    fix: "Give the guard a name: std::lock_guard<std::mutex> lock(m);",
    severity: "high", objective: "f", cwe: [667, 362, 366],
    detect: tidy("bugprone-unused-raii"),
  }),
  t({
    id: "condition-variable-wait", title: "Condition variable wait without a predicate",
    why: "Waits can wake up spuriously. Without re-checking the condition the thread carries on when it should not.",
    fix: "Pass a predicate to wait(), or wait inside a while loop that re-checks the condition.",
    severity: "medium", objective: "f", cwe: [667],
    cert: ["CON54-CPP"],
    detect: tidy("bugprone-spuriously-wake-up-functions", "cert-con54-cpp"),
  }),
  // ---- code quality that hides defects ---------------------------------------------------------------------------------
  t({
    id: "unused", title: "Unused variable, parameter or stored value",
    why: "A value that is set but never read is usually a mistake: the wrong variable was used, or a calculation was forgotten.",
    fix: "Remove it, or use it. Unused parameters can be left unnamed.",
    severity: "low", objective: "f", cwe: [563, 561],
    cpp23: ["0.2.1", "0.2.2"], autosar: ["M0-1-3", "A0-1-1", "A0-1-4"], c: ["2.7", "~2.8"], cpp08: ["0-1-3", "0-1-4", "0-1-11"],
    detect: [
      ...tidy("misc-unused-parameters", "misc-unused-using-decls"),
      ...cppcheck("unusedVariable", "unreadVariable", "unusedStructMember", "unusedPrivateFunction", "unassignedVariable", "unusedLabel", "redundantAssignment", "redundantInitialization"),
    ],
  }),
  t({
    id: "invariant-condition", title: "Condition is always true or false",
    why: "A test whose answer never changes means dead code, a typo, or a check that does not protect what you think it does.",
    fix: "Fix the condition, or delete the branch that can never run.",
    severity: "low", objective: "c", cwe: [570, 571, 561, 835],
    autosar: ["M0-1-2", "~M0-1-9"], c: ["14.3", "2.1"], cpp08: ["0-1-1", "0-1-2", "0-1-9"],
    detect: [
      ...tidy("bugprone-infinite-loop", "bugprone-redundant-branch-condition", "bugprone-branch-clone"),
      ...cppcheck("knownConditionTrueFalse", "duplicateCondition", "duplicateBranch", "identicalConditionAfterEarlyExit", "identicalInnerCondition", "oppositeInnerCondition", "unreachableCode", "duplicateExpression", "duplicateAssignExpression", "knownEmptyContainer", "knownArgument", "multiCondition"),
    ],
  }),
  t({
    id: "assignment-in-condition", title: "Assignment where a comparison was meant",
    why: "if (x = 5) assigns and then tests the result, so it is always true. One missing = causes it.",
    fix: "Write == to compare. If you do mean to assign, do it on its own line first.",
    severity: "medium", objective: "c", cwe: [481, 480],
    c: ["13.4"], cpp08: ["6-2-1"],
    detect: [...tidy("bugprone-assignment-in-if-condition"), ...cppcheck("assignmentInAssert", "incorrectLogicOperator")],
  }),
  t({
    id: "evaluation-order", title: "Result depends on evaluation order",
    why: "When one expression changes a variable and reads it elsewhere with no ordering guaranteed, different compilers give different answers.",
    fix: "Split the expression into separate statements so each step has one clear order.",
    severity: "medium", objective: "f", cwe: [768, 758],
    cert: ["EXP50-CPP", "~EXP30-C"], cpp23: ["4.6.1"], c: ["13.2"], cpp08: ["5-0-1"],
    detect: [...tidy("bugprone-inc-dec-in-conditions"), ...cppcheck("unknownEvaluationOrder")],
  }),
  t({
    id: "shadowing", title: "Name hides another variable",
    why: "An inner variable with the same name as an outer one makes it easy to change or read the wrong one.",
    fix: "Rename one of them.",
    severity: "low", objective: "c", cwe: [1109],
    cpp23: ["6.4.1"], autosar: ["A2-10-1"], c: ["5.3"], cpp08: ["2-10-2"],
    detect: cppcheck("shadowVariable", "shadowFunction", "shadowArgument"),
  }),
  t({
    id: "c-array", title: "C-style array",
    why: "A C array forgets its size the moment it is passed to a function, so every use needs the length passed separately and checked by hand.",
    fix: "Use std::array for a fixed size, std::vector otherwise, and std::span to pass a view.",
    severity: "low", objective: "d", cwe: [119],
    cpp23: ["~11.3.1"], autosar: ["A18-1-1"], cpp08: ["~5-0-15"],
    detect: tidy("cppcoreguidelines-avoid-c-arrays", "cppcoreguidelines-pro-bounds-pointer-arithmetic"),
  }),
  t({
    id: "string-construct", title: "std::string built from a bad pointer or size",
    why: "Constructing a string from a null pointer, or with the arguments swapped, is undefined behaviour or builds a huge string.",
    fix: "Check the pointer, and pass (count, char) in the right order.",
    severity: "medium", objective: "f", cwe: [476, 20],
    cert: ["STR51-CPP"],
    detect: tidy("bugprone-string-constructor", "bugprone-string-integer-assignment", "bugprone-suspicious-string-compare"),
  }),
];

const byEngine = new Map<string, Topic>();
for (const topic of TOPICS) for (const d of topic.detect) byEngine.set(`${d.tool}:${d.check}`, topic);

export function topicByEngine(tool: string, check: string): Topic | undefined {
  return byEngine.get(`${tool}:${check}`);
}

export function topicById(id: string): Topic | undefined {
  return TOPICS.find((x) => x.id === id);
}
