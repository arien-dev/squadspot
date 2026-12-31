import SwiftUI
import WidgetKit

// MARK: - Timeline

struct SquadSnapshotEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSquadSnapshot?
}

struct SquadSnapshotProvider: TimelineProvider {
    private func loadSnapshot() -> WidgetSquadSnapshot? {
        SharedStore().loadSnapshot()
    }

    func placeholder(in context: Context) -> SquadSnapshotEntry {
        SquadSnapshotEntry(date: Date(), snapshot: .placeholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (SquadSnapshotEntry) -> Void) {
        let snapshot = context.isPreview ? WidgetSquadSnapshot.placeholder : (loadSnapshot() ?? .placeholder)
        completion(SquadSnapshotEntry(date: Date(), snapshot: snapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SquadSnapshotEntry>) -> Void) {
        let now = Date()
        let entry = SquadSnapshotEntry(date: now, snapshot: loadSnapshot())
        // The app also reloads timelines after uploads and settings changes.
        // Fifteen minutes is the fallback refresh while the app is not active.
        let next = Calendar.current.date(byAdding: .minute, value: 15, to: now)
            ?? now.addingTimeInterval(15 * 60)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

// MARK: - Widget

struct SquadSpotWidget: Widget {
    let kind = "SquadSpotWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SquadSnapshotProvider()) { entry in
            SquadSpotWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("SquadSpot")
        .description("Standorte deines Squads auf einen Blick.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: - Theme (kept local so the extension does not link the app target)

private enum WidgetTheme {
    static func background(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x0A0A0A) : Color(hex: 0xF7F7F5)
    }

    static func surface(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x141414) : Color(hex: 0xFFFFFF)
    }

    static func textPrimary(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0xF5F5F5) : Color(hex: 0x0A0A0A)
    }

    static func textSecondary(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x999999) : Color(hex: 0x666666)
    }

    static func textTertiary(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x5F5F5F) : Color(hex: 0x9B9B9B)
    }

    static func live(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x00E676) : Color(hex: 0x00C853)
    }

    static func border(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color.white.opacity(0.12) : Color.black.opacity(0.10)
    }

    static func status(_ status: String, scheme: ColorScheme) -> Color {
        switch status {
        case "live": return live(scheme)
        case "paused": return textTertiary(scheme)
        default: return textSecondary(scheme)
        }
    }
}

private extension Color {
    init(hex: UInt) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0,
            opacity: 1.0
        )
    }
}

// MARK: - Formatting helpers (widget target has no app models)

private enum WidgetFormat {
    static func distance(_ meters: Double?) -> String {
        guard let meters else { return "–" }
        if meters < 1000 {
            return "\(Int(meters.rounded())) m"
        }
        return String(format: "%.1f km", locale: Locale(identifier: "de_DE"), meters / 1000)
    }

    static func shortTime(_ date: Date?, now: Date) -> String {
        guard let date else { return "–" }
        let minutes = Int(max(0, now.timeIntervalSince(date)) / 60)
        if minutes < 1 { return "<1 Min." }
        if minutes < 60 { return "\(minutes) Min." }
        if minutes < 24 * 60 { return "\(minutes / 60) Std." }
        return "\(minutes / (24 * 60)) T."
    }

    static func detail(for member: WidgetMemberSnapshot, now: Date) -> String {
        let distance = distance(member.distanceMeters)
        if member.status == "paused" {
            return "\(distance) · pausiert"
        }
        return "\(distance) · \(shortTime(member.updatedAt, now: now))"
    }
}

// MARK: - Entry view

struct SquadSpotWidgetEntryView: View {
    let entry: SquadSnapshotEntry

    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme

    private var deepLink: URL? {
        guard let squadId = entry.snapshot?.squadId else { return nil }
        return URL(string: "squadspot://squad/\(squadId)")
    }

    var body: some View {
        Group {
            switch family {
            case .accessoryRectangular:
                AccessoryRectangularView(snapshot: entry.snapshot, now: entry.date)
            case .systemMedium:
                MediumWidgetView(snapshot: entry.snapshot, now: entry.date)
            default:
                SmallWidgetView(snapshot: entry.snapshot, now: entry.date)
            }
        }
        .containerBackground(for: .widget) {
            WidgetTheme.background(scheme)
        }
        .widgetURL(deepLink)
    }
}

// MARK: - Shared pieces

private struct WidgetHeader: View {
    let title: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("SQUADSPOT")
                .font(.system(size: 9, weight: .bold))
                .tracking(1.4)
                .foregroundStyle(WidgetTheme.textSecondary(scheme))
                .lineLimit(1)
            Text(title)
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(WidgetTheme.textPrimary(scheme))
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct WidgetAvatar: View {
    let initials: String
    var size: CGFloat = 24
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Text(initials.isEmpty ? "?" : String(initials.prefix(2)))
            .font(.system(size: size * 0.40, weight: .bold))
            .foregroundStyle(WidgetTheme.background(scheme))
            .frame(width: size, height: size)
            .background(Circle().fill(WidgetTheme.textPrimary(scheme)))
    }
}

// MARK: - Small

private struct SmallWidgetView: View {
    let snapshot: WidgetSquadSnapshot?
    let now: Date
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetHeader(title: snapshot?.squadName ?? "Kein Squad")
            Spacer().frame(height: 7)

            let members = Array((snapshot?.members ?? []).prefix(4))
            if members.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Noch keine Standorte")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(WidgetTheme.textPrimary(scheme))
                        .lineLimit(1)
                    Text("Squad öffnen und teilen.")
                        .font(.system(size: 10))
                        .foregroundStyle(WidgetTheme.textSecondary(scheme))
                        .lineLimit(2)
                }
                Spacer(minLength: 0)
            } else {
                VStack(alignment: .leading, spacing: 3) {
                    ForEach(members) { member in
                        HStack(spacing: 5) {
                            WidgetAvatar(initials: member.initials, size: 22)
                            Circle()
                                .fill(WidgetTheme.status(member.status, scheme: scheme))
                                .frame(width: 6, height: 6)
                            Text(WidgetFormat.detail(for: member, now: now))
                                .font(.system(size: 11, weight: member.status == "live" ? .semibold : .regular))
                                .foregroundStyle(
                                    member.status == "live"
                                        ? WidgetTheme.textPrimary(scheme)
                                        : WidgetTheme.textSecondary(scheme)
                                )
                                .lineLimit(1)
                                .minimumScaleFactor(0.75)
                        }
                    }
                }
                Spacer(minLength: 0)
            }
        }
        .padding(12)
    }
}

// MARK: - Medium

private struct MediumWidgetView: View {
    let snapshot: WidgetSquadSnapshot?
    let now: Date
    @Environment(\.colorScheme) private var scheme

    private let columns = [
        GridItem(.flexible(), spacing: 8),
        GridItem(.flexible(), spacing: 8),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: snapshot?.squadName ?? "Kein Squad")

            let members = Array((snapshot?.members ?? []).prefix(4))
            if members.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Noch keine Standorte")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(WidgetTheme.textPrimary(scheme))
                    Text("Squad öffnen und teilen.")
                        .font(.system(size: 11))
                        .foregroundStyle(WidgetTheme.textSecondary(scheme))
                }
                Spacer(minLength: 0)
            } else {
                LazyVGrid(columns: columns, alignment: .leading, spacing: 6) {
                    ForEach(members) { member in
                        HStack(spacing: 7) {
                            WidgetAvatar(initials: member.initials, size: 28)
                            VStack(alignment: .leading, spacing: 1) {
                                HStack(spacing: 4) {
                                    Text(member.displayName)
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundStyle(WidgetTheme.textPrimary(scheme))
                                        .lineLimit(1)
                                    Circle()
                                        .fill(WidgetTheme.status(member.status, scheme: scheme))
                                        .frame(width: 6, height: 6)
                                }
                                Text(WidgetFormat.detail(for: member, now: now))
                                    .font(.system(size: 10))
                                    .foregroundStyle(WidgetTheme.textSecondary(scheme))
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.8)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                Spacer(minLength: 0)
            }
        }
        .padding(14)
    }
}

// MARK: - Lock screen accessory

private struct AccessoryRectangularView: View {
    let snapshot: WidgetSquadSnapshot?
    let now: Date

    var body: some View {
        let members = snapshot?.members ?? []
        if let first = members.first {
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 5) {
                    WidgetAvatar(initials: first.initials, size: 20)
                    Text(first.displayName)
                        .font(.system(size: 13, weight: .bold))
                        .lineLimit(1)
                    Circle()
                        .fill(statusColor(first.status))
                        .frame(width: 6, height: 6)
                }
                Text(WidgetFormat.detail(for: first, now: now))
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(1)
                Text(members.count > 1 ? "+\(members.count - 1) weitere · \(snapshot?.squadName ?? "")" : (snapshot?.squadName ?? "SquadSpot"))
                    .font(.system(size: 10))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 1) {
                Text("SquadSpot")
                    .font(.system(size: 13, weight: .bold))
                Text("Keine Standorte")
                    .font(.system(size: 12))
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func statusColor(_ status: String) -> Color {
        switch status {
        case "live": return .green
        case "paused": return .secondary
        default: return .orange
        }
    }
}
