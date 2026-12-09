import Foundation
#if canImport(ActivityKit)
import ActivityKit

// The Focus timer Live Activity's data. The widget extension
// (targets/widget/index.swift) declares the same struct with the same name
// and fields: ActivityKit matches the two by type name and decodes the
// content state from JSON, so any change here has to be made there too.
@available(iOS 16.1, *)
public struct AreteTimerAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    /// "focus", "break" or "reading".
    public var mode: String
    /// "Focus", "Break" or the book's title.
    public var title: String
    /// A short second line, such as "from p. 42". May be empty.
    public var detail: String
    /// Reading: when the clock would read 0:00 (session start plus time
    /// spent paused), so the lock screen can count up from it on its own.
    /// Countdown: when this run started.
    public var startDate: Date
    /// Countdown only: when it reaches 0:00.
    public var endDate: Date?
    /// Set while paused: the seconds the clock shows, frozen.
    public var pausedSeconds: Double?
  }

  /// "reading" or "pomodoro": one Live Activity of each kind at most.
  public var kind: String
}
#endif
