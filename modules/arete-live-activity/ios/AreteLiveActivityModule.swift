import ExpoModulesCore
#if canImport(ActivityKit)
import ActivityKit
#endif

// What the app sends for one timer. Times are epoch milliseconds, as JS
// holds them.
struct TimerStateRecord: Record {
  @Field var mode: String = "reading"
  @Field var title: String = ""
  @Field var detail: String = ""
  @Field var startMs: Double = 0
  @Field var endMs: Double?
  @Field var pausedSeconds: Double?
}

// The app side of the Focus timer Live Activity: the lock screen and Dynamic
// Island card that the AreteWidget extension draws while the reading timer or
// the Focus countdown runs. Every call is a no-op below iOS 16.2 or when the
// member has turned Live Activities off for Arete.
public class AreteLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AreteLiveActivity")

    Function("areActivitiesEnabled") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      #endif
      return false
    }

    // Starts the timer's Live Activity, or updates it when one of this kind
    // is already showing.
    AsyncFunction("show") { (kind: String, record: TimerStateRecord) async throws in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        try await TimerActivities.show(kind: kind, record: record)
      }
      #endif
    }

    AsyncFunction("end") { (kind: String) async in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        await TimerActivities.end(kind: kind)
      }
      #endif
    }

    // Clears every timer card: a timer only lives in the running app, so a
    // card left from before a relaunch is showing a timer that no longer
    // exists.
    AsyncFunction("endAll") { () async in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        await TimerActivities.end(kind: nil)
      }
      #endif
    }
  }
}

#if canImport(ActivityKit)
@available(iOS 16.2, *)
enum TimerActivities {
  static func contentState(from record: TimerStateRecord) -> AreteTimerAttributes.ContentState {
    AreteTimerAttributes.ContentState(
      mode: record.mode,
      title: record.title,
      detail: record.detail,
      startDate: Date(timeIntervalSince1970: record.startMs / 1000),
      endDate: record.endMs.map { Date(timeIntervalSince1970: $0 / 1000) },
      pausedSeconds: record.pausedSeconds
    )
  }

  static func show(kind: String, record: TimerStateRecord) async throws {
    let state = contentState(from: record)
    // A running countdown goes stale at its end, so the card can say it is
    // done even if the app is not awake to end it.
    let staleDate = state.pausedSeconds == nil ? state.endDate : nil
    let content = ActivityContent(state: state, staleDate: staleDate)

    let existing = Activity<AreteTimerAttributes>.activities.filter { $0.attributes.kind == kind }
    if let current = existing.first {
      await current.update(content)
      for extra in existing.dropFirst() {
        await extra.end(nil, dismissalPolicy: .immediate)
      }
      return
    }

    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
    _ = try Activity.request(
      attributes: AreteTimerAttributes(kind: kind),
      content: content,
      pushType: nil
    )
  }

  static func end(kind: String?) async {
    for activity in Activity<AreteTimerAttributes>.activities
    where kind == nil || activity.attributes.kind == kind {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}
#endif
