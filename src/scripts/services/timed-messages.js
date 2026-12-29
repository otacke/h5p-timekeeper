/** @constant {number} MS_IN_S Milliseconds in a second. */
const MS_IN_S = 1000;

/** Schedule messages by the time remaining on a countdown. */
export default class TimedMessages {
  /**
   * @param {object[]} messages Timed messages from the editor.
   * @param {number} [endTimeMs] Target timestamp for date-based countdowns.
   */
  constructor(messages, endTimeMs) {
    this.pending = [];
    this.messages = messages
      .filter((message) => typeof message?.text === 'string' && message.text.trim())
      .filter(({ time }) => typeof time === 'number' || typeof time === 'string')
      .map(({ time, text }) => ({
        timeMs: endTimeMs === undefined ? Number(time) * MS_IN_S : endTimeMs - Date.parse(time),
        text: text,
      }))
      .filter(({ timeMs }) => Number.isFinite(timeMs) && timeMs > 0)
      .sort((a, b) => b.timeMs - a.timeMs);
  }

  /**
   * Skip messages that have already passed when opening or restoring a timer.
   * @param {number} timeMs Initial remaining time in milliseconds.
   */
  start(timeMs) {
    this.pending = this.messages.filter((message) => message.timeMs <= timeMs);
  }

  /**
   * Collect all messages reached since the last tick, including delayed ticks.
   * @param {number} timeMs Remaining time in milliseconds.
   * @returns {string[]} Messages in chronological order.
   */
  getDue(timeMs) {
    const due = [];
    while (timeMs > 0 && this.pending[0]?.timeMs >= timeMs) {
      due.push(this.pending.shift().text);
    }
    return due;
  }
}
