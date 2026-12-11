/** Something that currently uses a product, such as a tournament that offers it. */
export type KnownUse = {
  key: string;
  kindLabel: string;
  name: string;
  href?: string;
};

/**
 * Known uses supplied by the screen that composes the catalog. The catalog does not
 * know which consumers exist. `uses` is undefined until the first load succeeds.
 */
export type KnownUsesSource = {
  uses: ReadonlyMap<number, KnownUse[]> | undefined;
  failed: boolean;
  reload: () => Promise<void>;
};
