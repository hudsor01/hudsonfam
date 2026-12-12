// Bun scripts import src/lib modules that start with `import "server-only"`.
// The package is not installed (Next vendors it), so this preload registers
// a virtual empty module. No Bun type definitions are installed, so the
// global is reached through a local structural cast.
type BunGlobal = {
  Bun: {
    plugin(p: {
      name: string;
      setup(build: {
        module(
          specifier: string,
          cb: () => { exports: Record<string, unknown>; loader: "object" }
        ): void;
      }): void;
    }): void;
  };
};

(globalThis as unknown as BunGlobal).Bun.plugin({
  name: "server-only-noop",
  setup(build) {
    build.module("server-only", () => ({ exports: {}, loader: "object" }));
  },
});
