/**
 * LANTERN MAZE: The Ember Trail — hand-in entry point.
 *
 * This is the program the grader runs to collect the game. It takes the
 * finished game (game/) and its four screenshots (screenshots/) out of this
 * repository, lays them down in the hand-in folder, and asks the kit's
 * dossier builder to describe everything in dossier.json.
 *
 * The hand-in folder comes from MAKEFUN_OUTPUT_DIR when that variable is
 * set, and falls back to /output otherwise. The folder is created when it
 * does not exist yet, and it is never emptied or rebuilt from scratch:
 * whatever the grader already put there stays put.
 *
 * Node 22+, standard library only. Run it from anywhere; the repository
 * root is worked out from this file's own location, not from the shell's
 * working directory.
 */

import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildDossier } from "./vendor/makefun-game.ts";

/** How much of the game's source text the dossier is allowed to carry. */
const SOURCE_TEXT_BUDGET = 163_840;

/** Where the hand-in goes when the environment says nothing. */
const FALLBACK_OUTPUT_DIR = "/output";

/** The two trees that make up the entry. */
const TREES_TO_HAND_IN = ["game", "screenshots"] as const;

/**
 * The folder this file lives in is the repository root: main.ts sits at
 * the root by definition, so its own directory is the anchor for every
 * path that follows.
 */
function repositoryRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** Pick the hand-in folder: environment first, /output when unset. */
function handInDir(): string {
  const fromEnv = (process.env.MAKEFUN_OUTPUT_DIR ?? "").trim();
  return resolve(fromEnv === "" ? FALLBACK_OUTPUT_DIR : fromEnv);
}

/**
 * Mirror one tree into another, file by file. Directories are created as
 * they are met; regular files are copied over. Returns how many files
 * landed, so the run can say what it did.
 */
function mirrorTree(sourceDir: string, targetDir: string): number {
  mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copied += mirrorTree(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      copied += 1;
    }
    // Anything that is neither a plain file nor a directory (links,
    // sockets, …) is left behind on purpose: the entry is static files.
  }
  return copied;
}

/** The whole hand-in, in order: folders first, dossier last. */
async function handIn(): Promise<void> {
  const root = repositoryRoot();
  const out = handInDir();

  // Make sure the destination exists before anything is written into it.
  // Recursive creation only — nothing here ever removes a directory.
  mkdirSync(out, { recursive: true });

  let totalFiles = 0;
  for (const tree of TREES_TO_HAND_IN) {
    totalFiles += mirrorTree(join(root, tree), join(out, tree));
  }

  // The dossier is a description of the repository's own game/ and
  // screenshots/, so it is built from the root, not from the copies.
  const dossier = await buildDossier(root, {
    text_max_bytes: SOURCE_TEXT_BUDGET,
  });
  const dossierPath = join(out, "dossier.json");
  writeFileSync(dossierPath, dossier);

  console.log(`lantern-maze: copied ${totalFiles} files to ${out}`);
  console.log(`lantern-maze: dossier.json is ${dossier.byteLength} bytes`);
}

handIn().catch((error: unknown) => {
  console.error(
    `lantern-maze: hand-in failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
