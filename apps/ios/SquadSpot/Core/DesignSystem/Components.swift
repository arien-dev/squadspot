import SwiftUI

// MARK: - Surfaces

/// Translucent surface with a material blur, thin tint and hairline border.
struct GlassCard<Content: View>: View {
    @Environment(\.colorScheme) private var scheme
    private let padding: CGFloat
    private let content: Content

    init(padding: CGFloat = 20, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.content = content()
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: SquadTheme.cardRadius, style: .continuous)
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(padding)
            .background(.ultraThinMaterial, in: shape)
            .background(
                shape.fill(SquadTheme.surface(scheme).opacity(SquadTheme.glassOpacity(scheme)))
            )
            .overlay(shape.strokeBorder(SquadTheme.border(scheme), lineWidth: 1))
    }
}

// MARK: - Buttons

struct SquadPrimaryButton: View {
    let title: String
    var isLoading: Bool = false
    let action: () -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                if isLoading {
                    ProgressView()
                        .tint(SquadTheme.background(scheme))
                        .scaleEffect(0.85)
                }
                Text(title)
                    .font(.squadLabel)
                    .multilineTextAlignment(.center)
            }
            .foregroundStyle(SquadTheme.background(scheme))
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 20)
            .background(
                Capsule(style: .continuous)
                    .fill(SquadTheme.textPrimary(scheme).opacity(isEnabled && !isLoading ? 1 : 0.35))
            )
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled || isLoading)
    }
}

struct SquadSecondaryButton: View {
    let title: String
    let action: () -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.squadLabel)
                .foregroundStyle(SquadTheme.textPrimary(scheme).opacity(isEnabled ? 1 : 0.4))
                .frame(minHeight: 46)
                .padding(.horizontal, 18)
                .background(
                    Capsule(style: .continuous)
                        .fill(SquadTheme.surface(scheme).opacity(scheme == .dark ? 0.35 : 0.55))
                )
                .overlay(
                    Capsule(style: .continuous)
                        .strokeBorder(SquadTheme.borderStrong(scheme), lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

// MARK: - Text fields

struct SquadFieldModifier: ViewModifier {
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: SquadTheme.fieldRadius, style: .continuous)
        content
            .font(.squadBody)
            .foregroundStyle(SquadTheme.textPrimary(scheme))
            .padding(.horizontal, 14)
            .padding(.vertical, 13)
            .background(shape.fill(SquadTheme.surface(scheme).opacity(scheme == .dark ? 0.55 : 0.8)))
            .overlay(shape.strokeBorder(SquadTheme.borderStrong(scheme), lineWidth: 1))
    }
}

extension View {
    func squadField() -> some View {
        modifier(SquadFieldModifier())
    }
}

struct SquadFieldLabel: View {
    let text: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Text(text)
            .font(.squadCaption)
            .foregroundStyle(SquadTheme.textSecondary(scheme))
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Typography helpers

struct SectionLabel: View {
    let text: String
    @Environment(\.colorScheme) private var scheme

    init(_ text: String) {
        self.text = text
    }

    var body: some View {
        Text(text.uppercased())
            .font(.squadSection)
            .tracking(1.4)
            .foregroundStyle(SquadTheme.textSecondary(scheme))
    }
}

struct ScreenHeaderView: View {
    let title: String
    var subtitle: String? = nil
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.squadTitle)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
            if let subtitle {
                Text(subtitle)
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Status & avatars

struct InitialsAvatar: View {
    let initials: String
    var size: CGFloat = 40
    var muted: Bool = false
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Text(initials.isEmpty ? "?" : String(initials.prefix(2)))
            .font(.system(size: size * 0.34, weight: .bold))
            .foregroundStyle(muted ? SquadTheme.textSecondary(scheme) : SquadTheme.background(scheme))
            .frame(width: size, height: size)
            .background(
                Circle().fill(
                    muted
                        ? SquadTheme.textSecondary(scheme).opacity(0.16)
                        : SquadTheme.textPrimary(scheme)
                )
            )
    }
}

struct StatusDot: View {
    let status: MemberStatus
    var size: CGFloat = 9
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Circle()
            .fill(SquadTheme.statusColor(status, scheme: scheme))
            .frame(width: size, height: size)
    }
}

struct StatusBadge: View {
    let status: MemberStatus
    var text: String? = nil
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        HStack(spacing: 6) {
            StatusDot(status: status, size: 7)
            Text(text ?? status.label)
                .font(.squadCaption)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
                .lineLimit(1)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Capsule().fill(SquadTheme.surface(scheme).opacity(0.6)))
        .overlay(Capsule().strokeBorder(SquadTheme.border(scheme), lineWidth: 1))
    }
}

// MARK: - Banners

struct ErrorBanner: View {
    let message: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Text(message)
            .font(.squadBodyMedium)
            .foregroundStyle(SquadTheme.error(scheme))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(SquadTheme.error(scheme).opacity(0.10))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(SquadTheme.error(scheme).opacity(0.35), lineWidth: 1)
            )
    }
}

struct InfoBanner: View {
    let message: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Text(message)
            .font(.squadBodyMedium)
            .foregroundStyle(SquadTheme.textPrimary(scheme))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(SquadTheme.textPrimary(scheme).opacity(0.05))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(SquadTheme.border(scheme), lineWidth: 1)
            )
    }
}

// MARK: - Pickers & choices

struct PillPicker<Option: Hashable>: View {
    let options: [Option]
    @Binding var selection: Option
    var isEnabled: Bool = true
    let label: (Option) -> String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(options, id: \.self) { option in
                    let selected = option == selection
                    Button {
                        selection = option
                    } label: {
                        Text(label(option))
                            .font(.squadLabel)
                            .foregroundStyle(
                                selected
                                    ? SquadTheme.background(scheme)
                                    : SquadTheme.textPrimary(scheme)
                            )
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)
                            .background(
                                Capsule(style: .continuous)
                                    .fill(
                                        selected
                                            ? SquadTheme.textPrimary(scheme)
                                            : SquadTheme.surface(scheme).opacity(
                                                scheme == .dark ? 0.65 : 0.72
                                            )
                                    )
                            )
                            .overlay(
                                Capsule(style: .continuous)
                                    .strokeBorder(
                                        selected ? Color.clear : SquadTheme.borderStrong(scheme),
                                        lineWidth: 1
                                    )
                            )
                    }
                    .buttonStyle(.plain)
                    .disabled(!isEnabled)
                }
            }
        }
    }
}

struct ChoiceRow: View {
    let title: String
    let description: String
    let isSelected: Bool
    let action: () -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 12) {
                Circle()
                    .strokeBorder(
                        isSelected ? SquadTheme.textPrimary(scheme) : SquadTheme.borderStrong(scheme),
                        lineWidth: 1.5
                    )
                    .background(
                        Circle()
                            .fill(isSelected ? SquadTheme.textPrimary(scheme) : Color.clear)
                            .padding(4)
                    )
                    .frame(width: 18, height: 18)
                    .padding(.top, 2)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(SquadTheme.textPrimary(scheme))
                    Text(description)
                        .font(.squadBodyMedium)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: SquadTheme.fieldRadius, style: .continuous)
                    .fill(isSelected ? SquadTheme.textPrimary(scheme).opacity(0.05) : Color.clear)
            )
            .overlay(
                RoundedRectangle(cornerRadius: SquadTheme.fieldRadius, style: .continuous)
                    .strokeBorder(
                        isSelected ? SquadTheme.textPrimary(scheme) : SquadTheme.border(scheme),
                        lineWidth: 1
                    )
            )
            .opacity(isEnabled ? 1 : 0.5)
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

struct SquadDivider: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Rectangle()
            .fill(SquadTheme.border(scheme))
            .frame(height: 1)
    }
}

struct EmptyStateView: View {
    let title: String
    let bodyText: String
    var actionTitle: String? = nil
    var action: (() -> Void)? = nil
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(spacing: 10) {
            Text(title)
                .font(.squadHeadline)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
                .multilineTextAlignment(.center)
            Text(bodyText)
                .font(.squadBodyMedium)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
                .multilineTextAlignment(.center)
            if let actionTitle, let action {
                SquadPrimaryButton(title: actionTitle, action: action)
                    .padding(.top, 6)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 18)
    }
}

struct BrandMark: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(SquadTheme.liveAccent(scheme))
                .frame(width: 10, height: 10)
            Text("SQUADSPOT")
                .font(.squadSection)
                .tracking(1.4)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
        }
    }
}
