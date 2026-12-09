# Which commit broke it? `git bisect`

There is no git in this exercise, but the transcript below is what a real session looks like.

## The history

`git log --oneline`, oldest first (1.2.0 is known to work; 1.4.0 crashes with `repro.cfg`):

```
 1  1e0c4b8  Release 1.2.0
 2  7a39d02  Add FakeTransport for tests
 3  b4c71f5  Config: ignore blank lines and comments
 4  29e8a6d  Add the ring buffer for readings
 5  d05b3c9  Agent: send a packet per batch
 6  6f12e47  Release 1.3.0
 7  e83a0b6  Rename ReadingRing::pop_all to drain
 8  4c9d7a1  Config: report unknown keys
 9  a52f81e  Allow device names up to 64 characters (BCN-88)
10  0b6e3d4  Config: batch_size up to 64
11  91f4c8a  Packet: document the reading count
12  c9d41e7  Release 1.4.0
```

## The session

`git bisect` picks the commit in the middle of the range, you build it and run the repro (here: ASan build with `repro.cfg`), and
you tell it `good` or `bad`. Every answer halves the range.

```
$ git bisect start
$ git bisect bad  c9d41e7        # 1.4.0 crashes
$ git bisect good 1e0c4b8        # 1.2.0 is fine
Bisecting: 5 revisions left to test after this (roughly 3 steps)
[6f12e47] Release 1.3.0
$ ./repro.sh                     # build with ASan, run with repro.cfg
no error
$ git bisect good
Bisecting: 2 revisions left to test after this (roughly 2 steps)
[a52f81e] Allow device names up to 64 characters (BCN-88)
$ ./repro.sh
==13==ERROR: AddressSanitizer: heap-buffer-overflow ...
$ git bisect bad
Bisecting: 0 revisions left to test after this (roughly 0 steps)
[4c9d7a1] Config: report unknown keys
$ ./repro.sh
no error
$ git bisect good
a52f81e is the first bad commit
```

(The last line is what `git bisect` prints when it has no commit left to test. Look at what it tested, in order, and you can
read the answer off the transcript.)

## Why bisect works, and when it does not

- It needs a **repro that gives the same answer every time**. A flaky test makes it mark a commit `good` that is bad and send you to the wrong commit.
- It needs history where **every commit builds**. A commit that does not build must be skipped (`git bisect skip`).
- It needs the bug to be **monotone**: good, good, good, then bad from some commit on. A bug that comes and goes breaks it.
- It finds the commit that **made the bug reachable**, which is not always the line that is wrong. Here the commit changed a limit in
  one file. The crash is in another, and that is the one you fix.

## Your answers (in `answers.txt`)

1. `first-bad-commit:` the hash `git bisect` reports.
2. `bisect-builds-for-1000-commits:` the most builds bisect needs to find the culprit among 1000 commits (halve the range each time).
3. `culprit-file:` the file that the first bad commit changed (read the commit message, then look at that code).
