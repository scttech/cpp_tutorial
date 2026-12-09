# INC-731: device 7 crashes when it sends

**Reported by:** Support   **Severity:** high   **Component:** beacon

## What the customer says

"Our furnace room device (device 7) restarts every few minutes and the dashboard shows gaps. The other devices in the
building are fine. It started after we upgraded to 1.4.0."

## What we know

- The device config is in `repro.cfg` (it is the real one, with the secrets removed).
- The same build runs on the other devices without trouble.
- A debug build with AddressSanitizer, run with that config, stops at the first packet with this report:

```
==13==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x50700000006e at pc 0x559270654ade bp 0x7ffdef6112b0 sp 0x7ffdef6112a8
WRITE of size 1 at 0x50700000006e thread T0
    #0 0x559270654add in beacon::encode_packet(std::string const&, std::vector<beacon::Reading> const&) /work/beacon/packet.cpp:61:8
    #1 0x559270641fb6 in beacon::Agent::tick(unsigned int) /work/beacon/agent.cpp:10:46
    #2 0x55927065cc76 in main /work/main.cpp:20:104
    #3 0x7fa8b31fd1c9  (/lib/x86_64-linux-gnu/libc.so.6+0x2a1c9)

0x50700000006e is located 0 bytes after 78-byte region [0x507000000020,0x50700000006e)
allocated by thread T0 here:
    #0 0x55927063f991 in operator new[](unsigned long) (/work/a.out+0x11d991)
    #1 0x5592706543a5 in beacon::encode_packet(std::string const&, std::vector<beacon::Reading> const&) /work/beacon/packet.cpp:49:34
    #2 0x559270641fb6 in beacon::Agent::tick(unsigned int) /work/beacon/agent.cpp:10:46
```

(On the real device there is no sanitizer: the same bug overwrites a byte next to the buffer, and the device crashes
somewhere else, later. That is why it looked random.)

## What to do

1. Read the report and find where the memory error is, and which buffer it is about.
2. Reproduce it in a test, and watch the test fail on the current code.
3. Fix the **cause**. The wire format must stay as it is: the server is not changing.
4. Work out which commit introduced it (`BISECT.md`) and fill in `answers.txt`.
