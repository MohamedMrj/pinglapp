# Vendored libraries

Pinglapp loads no code from CDNs. These libraries are served from this folder, and only when a feature needs them.

| File | Library | Licence | Loaded when |
|---|---|---|---|
| `peerjs-1.5.5.min.js` | [PeerJS](https://peerjs.com) 1.5.5, `dist/peerjs.min.js` | MIT, `peerjs.LICENSE.txt` | someone shares or joins a whiteboard |
| `supabase-js-2.119.0.js` | [supabase-js](https://github.com/supabase/supabase-js) 2.119.0, `dist/umd/supabase.js` | MIT, `supabase-js.LICENSE.txt` | the account dialog opens, or someone is already signed in |

- The files are byte-for-byte copies of the files in the npm packages (`npm pack peerjs@1.5.5 @supabase/supabase-js@2.119.0`).
- `index.html` still checks each file with its Subresource Integrity hash (`PEERJS.sri`, `ACCT_LIB.sri`).
- `node build.mjs` fails if a file is missing or no longer matches its hash.
- `.gitattributes` marks the folder `-text`, so git never changes line endings: that would break the hashes.
- The portable single file embeds PeerJS with its licence. It leaves out supabase-js, because accounts are off on `file://`.

## Updating a library

1. Get the new file from npm: `npm pack <package>@<version>`, then unpack it.
2. Put the file here with the version in its name, and remove the old one.
3. Compute the hash: `openssl dgst -sha384 -binary <file> | openssl base64 -A`, and put `sha384-<hash>` with the new path into `index.html`.
4. Update the file names in `build.mjs` (`VENDOR`), this table, and `README.md`.
5. Run the full build-test.
