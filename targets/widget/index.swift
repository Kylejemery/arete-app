import ActivityKit
import WidgetKit
import SwiftUI

// The Arete widget extension: the home-screen Daily Line, and the Focus timer
// Live Activity shown on the lock screen and in the Dynamic Island.

// The Arete home-screen widget: one line from the tradition each day.
// Fetches the public daily-quote endpoint (deterministic per day, so every
// refresh shows the same line until midnight) and falls back to a bundled
// quote offline.

private let GOLD = Color(red: 0.788, green: 0.659, blue: 0.298)
private let PARCHMENT = Color(red: 0.878, green: 0.835, blue: 0.710)
private let NAVY = Color(red: 0.102, green: 0.102, blue: 0.180)
private let MUTED = Color(red: 0.541, green: 0.608, blue: 0.690)

struct QuoteEntry: TimelineEntry {
    let date: Date
    let text: String
    let author: String
}

private let FALLBACK = QuoteEntry(
    date: Date(),
    text: "The impediment to action advances action. What stands in the way becomes the way.",
    author: "Marcus Aurelius"
)

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> QuoteEntry { FALLBACK }

    func getSnapshot(in context: Context, completion: @escaping (QuoteEntry) -> Void) {
        completion(FALLBACK)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<QuoteEntry>) -> Void) {
        guard let url = URL(string: "https://arete-app-production.up.railway.app/api/widget/quote") else {
            completion(Timeline(entries: [FALLBACK], policy: .after(nextRefresh())))
            return
        }
        let task = URLSession.shared.dataTask(with: url) { data, _, _ in
            var entry = FALLBACK
            if let data = data,
               let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let text = json["text"] as? String,
               let author = json["author"] as? String {
                entry = QuoteEntry(date: Date(), text: text, author: author)
            }
            completion(Timeline(entries: [entry], policy: .after(nextRefresh())))
        }
        task.resume()
    }

    private func nextRefresh() -> Date {
        Calendar.current.date(byAdding: .hour, value: 6, to: Date()) ?? Date().addingTimeInterval(21600)
    }
}

struct AreteWidgetView: View {
    var entry: QuoteEntry
    @Environment(\.widgetFamily) var family

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("A R E T E")
                .font(.system(size: 9, weight: .bold))
                .kerning(1.5)
                .foregroundColor(GOLD)
            Spacer(minLength: 2)
            Text(entry.text)
                .font(.system(size: family == .systemSmall ? 12 : 14, weight: .medium, design: .serif))
                .italic()
                .foregroundColor(PARCHMENT)
                .minimumScaleFactor(0.6)
                .lineLimit(family == .systemSmall ? 6 : 4)
            Text("— " + entry.author)
                .font(.system(size: 10, weight: .semibold))
                .foregroundColor(MUTED)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .containerBackground(NAVY, for: .widget)
    }
}

struct AreteWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AreteQuoteWidget", provider: Provider()) { entry in
            AreteWidgetView(entry: entry)
        }
        .configurationDisplayName("Daily Line")
        .description("One line from the tradition, every day.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Focus timer Live Activity

// Must match AreteTimerAttributes in
// modules/arete-live-activity/ios/AreteTimerAttributes.swift field for field:
// ActivityKit pairs the app's struct and this one by name.
struct AreteTimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var mode: String          // "focus", "break" or "reading"
        var title: String         // "Focus", "Break" or the book's title
        var detail: String        // e.g. "from p. 42"; may be empty
        var startDate: Date       // reading: when the clock reads 0:00; countdown: run start
        var endDate: Date?        // countdown only: when it reaches 0:00
        var pausedSeconds: Double? // set while paused: the frozen clock value
    }

    var kind: String              // "reading" or "pomodoro"
}

private func timerIcon(_ mode: String) -> String {
    switch mode {
    case "reading": return "book.fill"
    case "break": return "cup.and.saucer.fill"
    default: return "timer"
    }
}

private func timerLabel(_ state: AreteTimerAttributes.ContentState) -> String {
    let base: String
    switch state.mode {
    case "reading": base = "READING"
    case "break": base = "BREAK"
    default: base = "FOCUS"
    }
    return state.pausedSeconds != nil ? base + " · PAUSED" : base
}

private func clockString(_ seconds: Double) -> String {
    let total = max(0, Int(seconds.rounded(.down)))
    let h = total / 3600
    let m = (total % 3600) / 60
    let s = total % 60
    return h > 0
        ? String(format: "%d:%02d:%02d", h, m, s)
        : String(format: "%d:%02d", m, s)
}

// The running clock. The system ticks it on its own, so the app never has to
// wake up to move it: a countdown runs to its end date, the reading timer
// counts up from its start date, and a paused timer shows a fixed value.
struct TimerClock: View {
    let state: AreteTimerAttributes.ContentState
    let isStale: Bool

    var body: some View {
        if let paused = state.pausedSeconds {
            Text(clockString(paused))
        } else if let end = state.endDate {
            if isStale || end <= Date() {
                Text("Done")
            } else {
                Text(timerInterval: min(state.startDate, end)...end, countsDown: true)
            }
        } else {
            Text(state.startDate, style: .timer)
        }
    }
}

struct TimerLockScreenView: View {
    let context: ActivityViewContext<AreteTimerAttributes>

    var body: some View {
        let state = context.state
        HStack(spacing: 14) {
            Image(systemName: timerIcon(state.mode))
                .font(.system(size: 22, weight: .semibold))
                .foregroundColor(GOLD)
            VStack(alignment: .leading, spacing: 3) {
                Text(timerLabel(state))
                    .font(.system(size: 10, weight: .bold))
                    .kerning(1.5)
                    .foregroundColor(GOLD)
                Text(state.title)
                    .font(.system(size: 15, weight: .semibold, design: .serif))
                    .foregroundColor(PARCHMENT)
                    .lineLimit(1)
                if !state.detail.isEmpty {
                    Text(state.detail)
                        .font(.system(size: 12))
                        .foregroundColor(MUTED)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 8)
            TimerClock(state: state, isStale: context.isStale)
                .font(.system(size: 34, weight: .semibold, design: .rounded))
                .monospacedDigit()
                .foregroundColor(PARCHMENT)
                .multilineTextAlignment(.trailing)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .frame(maxWidth: 140, alignment: .trailing)
        }
        .padding(16)
        .activityBackgroundTint(NAVY)
        .activitySystemActionForegroundColor(GOLD)
    }
}

struct AreteTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AreteTimerAttributes.self) { context in
            TimerLockScreenView(context: context)
                .widgetURL(URL(string: "arete://timer"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: timerIcon(context.state.mode))
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundColor(GOLD)
                        .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerClock(state: context.state, isStale: context.isStale)
                        .font(.system(size: 24, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundColor(PARCHMENT)
                        .multilineTextAlignment(.trailing)
                        .lineLimit(1)
                        .frame(maxWidth: 110, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(timerLabel(context.state))
                            .font(.system(size: 10, weight: .bold))
                            .kerning(1.5)
                            .foregroundColor(GOLD)
                        Text(context.state.title)
                            .font(.system(size: 14, weight: .semibold, design: .serif))
                            .foregroundColor(PARCHMENT)
                            .lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if !context.state.detail.isEmpty {
                        Text(context.state.detail)
                            .font(.system(size: 12))
                            .foregroundColor(MUTED)
                            .lineLimit(1)
                    }
                }
            } compactLeading: {
                Image(systemName: timerIcon(context.state.mode))
                    .foregroundColor(GOLD)
            } compactTrailing: {
                TimerClock(state: context.state, isStale: context.isStale)
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .foregroundColor(PARCHMENT)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 56)
            } minimal: {
                Image(systemName: timerIcon(context.state.mode))
                    .foregroundColor(GOLD)
            }
            .widgetURL(URL(string: "arete://timer"))
            .keylineTint(GOLD)
        }
    }
}

@main
struct AreteWidgetBundle: WidgetBundle {
    var body: some Widget {
        AreteWidget()
        AreteTimerLiveActivity()
    }
}
