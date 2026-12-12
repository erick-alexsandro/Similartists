/**
 * Escape Lucene special characters in a user-supplied search string so the
 * MusicBrainz query parser treats them literally.
 *
 * Lucene reserved characters: + - && || ! ( ) { } [ ] ^ " ~ * ? : \ /
 *
 * @param {string} input
 * @returns {string}
 */
export function escapeLucene(input) {
  return input.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, "\\$&");
}
