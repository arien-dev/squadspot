import SwiftUI

/// Values mirror shared/design-tokens/tokens.json.
enum SquadTheme {
    static let cardRadius: CGFloat = 20
    static let sheetRadius: CGFloat = 28
    static let fieldRadius: CGFloat = 14
    static let grid: CGFloat = 8

    static func background(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x0A0A0A) : Color(hex: 0xF7F7F5)
    }

    static func surface(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x141414) : Color(hex: 0xFFFFFF)
    }

    static func glassOpacity(_ scheme: ColorScheme) -> Double {
        scheme == .dark ? 0.65 : 0.72
    }

    static func border(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color.white.opacity(0.12)
            : Color.black.opacity(0.10)
    }

    static func borderStrong(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color.white.opacity(0.24)
            : Color.black.opacity(0.22)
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

    static func liveAccent(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x00E676) : Color(hex: 0x00C853)
    }

    static func error(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0xFFB4AB) : Color(hex: 0xB3261E)
    }

    static func statusColor(_ status: MemberStatus, scheme: ColorScheme) -> Color {
        switch status {
        case .live: return liveAccent(scheme)
        case .stale: return textSecondary(scheme)
        case .paused: return textTertiary(scheme)
        }
    }
}

extension Color {
    init(hex: UInt, alpha: Double = 1.0) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0,
            opacity: alpha
        )
    }
}

extension Font {
    static let squadDisplay = Font.system(size: 34, weight: .heavy, design: .default)
    static let squadTitle = Font.system(size: 24, weight: .bold, design: .default)
    static let squadHeadline = Font.system(size: 18, weight: .bold, design: .default)
    static let squadBody = Font.system(size: 15, weight: .regular, design: .default)
    static let squadBodyMedium = Font.system(size: 14, weight: .regular, design: .default)
    static let squadLabel = Font.system(size: 14, weight: .semibold, design: .default)
    static let squadCaption = Font.system(size: 12, weight: .medium, design: .default)
    static let squadSection = Font.system(size: 11, weight: .bold, design: .default)
    static let squadMono = Font.system(size: 28, weight: .heavy, design: .monospaced)
    static let squadMonoInput = Font.system(size: 20, weight: .bold, design: .monospaced)
}
