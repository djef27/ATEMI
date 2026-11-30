import fs from 'fs';
import path from 'path';

describe('ARCH-001 — secret-bearing audit artifact', () => {
  it('is no longer present at the repository root', () => {
    // Presence only: the file's contents (which may hold a credential) are
    // deliberately never read by this guard.
    const repositoryRootArtifact = path.join(process.cwd(), '_audit.js');

    expect(fs.existsSync(repositoryRootArtifact)).toBe(false);
  });
});
