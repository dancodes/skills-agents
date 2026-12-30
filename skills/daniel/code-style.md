# Code style

Shared by the impl agent and the agent-workflows runner, which adds this file to its agents' prompts.

### CP1: Long inline if

This is bad code:

```
(isV2
      ? panels != null && panels.items.length > 0
      : legacy_items.length > 0),
```

When a boolean expression combines more than two conditions, or when a ternary's branches are compound expressions, extract each branch into a named const boolean (for example hasV2Items) so the final expression reads as plain English. Never inline a multi-line ternary inside an object property.

### CP2: Flattening

Build derived data in named steps, one concept per const, with no logic nested inside object literals. Name each intermediate by what it is (mapped, unmapped, unmappedGroup), not by how it is used. 

Optional parts are xpressed as a list of zero or one element (cond ? [x] : []), so the final exported value is a plain spread of named parts — no ternaries, no .length guards, no inline .filter().map() chains inside a property value.

This is bad code:

```
const mapped = new Set(mappedGroups.flatMap((g) => g.subsections.map((s) => s.section?.section)));
  const otherGroup: Group = {
    title: "Other",
    subtitle: "Sections not placed in a group",
    subsections: writableSections.filter((s) => !mapped.has(s.section)).map((s) => sub({ title: s.name, section: s.section })),
  };
  export const groups = otherGroup.subsections.length === 0 ? mappedGroups : [...mappedGroups, otherGroup];
```

This is good code:

```
const mapped = new Set(mappedGroups.flatMap((g) => g.subsections.map((s) => s.section?.section)));
const unmapped = writableSections.filter((s) => !mapped.has(s.section));

const unmappedGroup = unmapped.length > 0 ? [{
  title: "Other",
  subtitle: "Sections not placed in a group",
  subsections: unmapped.map((s) => sub({ title: s.name, section: s.section })),
}] : [];

export const groups: readonly Group[] = [...mappedGroups, ...unmappedGroup];
```
### CP3: Top-down order

Order definitions in a file so it reads top to bottom, like a newspaper: the entry point or public container first, then the functions and classes it calls, then the leaves they call. A reader meets each name at its call site before its definition. Helpers sit below their first caller, in the order that caller uses them. A class's public methods come before the private helpers they call.

The one exception: a definition that module-level code runs at load time (a `const` arrow function, a class, a base class) must stay above that code, because it is not hoisted.
