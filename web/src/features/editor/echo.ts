/**
 * Tells the editor's own text, coming back through the app, from a change made
 * outside. The app answers late when the computer is busy: by then more may
 * have been typed, and applying that answer would delete it.
 */
export class Echoes {
  private sent: string[] = [];

  /** The editor told the app this text. */
  send(text: string) {
    this.sent.push(text);
  }

  /** Whether a text from the app is only one the editor sent before. */
  receive(text: string): boolean {
    const at = this.sent.indexOf(text);
    // From outside: what was on its way is part of the past.
    this.sent = at < 0 ? [] : this.sent.slice(at + 1);
    return at >= 0;
  }
}
