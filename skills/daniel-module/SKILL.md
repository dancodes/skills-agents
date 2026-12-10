---
name: daniel-module
description: Daniel's definition of a module, which is a responsibility behind a contract that hides one decision that may change. Load when planning which modules an implementation adds, when describing or grading existing code as module, leaky or tangled, or when Daniel says module, contract or coupling about code design.
---

# /daniel-module

This skill is a definition only. It prescribes no steps. Use its words when
you plan the modules of an implementation or describe existing code.

A module is **a responsibility behind a contract, which hides one decision
that may change**. That is Parnas's 1972 meaning: a work assignment, not a
language construct. "Decoupled" is the property a module has, so use it to
grade code, not to name it.

## Three words

- **Module**: the responsibility, plus the decision it hides (which API,
  which storage, which formula).
- **Contract**: everything callers may know: signatures, types and errors,
  written in the app's words and never the provider's.
- **Coupling**: anything a caller knows beyond the contract.

## Six tests a module must pass

1. You can state its job in one sentence without "and".
2. The contract names no vendor type, error or config.
3. Imports go one way. Callers import only the contract, and the module
   imports nothing from the app except contract types.
4. Delete: remove the implementation, and only the one wiring line breaks.
5. Swap: a second implementation needs no caller changes.
6. Hand-off: someone can build it from the contract alone.

A pure function can pass all six. It needs no class or package.

## Card for planning a module

```
Module:   Stock prices
Owns:     price of a ticker on a date
Hides:    which provider (its auth, caching, rate limits)
Contract: getPrice(ticker: Ticker, on: Date): Promise<Money | null>
Fails:    PriceUnavailable
Status:   planned | stub | real
Wired at: one import
```

A module that is not needed yet is the signature plus a stub. In the example
above, the stub returns `null`. Skip registries and dependency injection
until a second implementation exists.

## Describing existing code

Use the same card and add a `Leaks:` line. Then grade it:

- **Module**: no leaks.
- **Leaky**: a contract exists, but callers know more. Name each leak.
- **Tangled**: there is no contract, and the logic lives in the callers.

Name each leak by kind: data shape, shared state, call order, vendor types,
errors or config.
