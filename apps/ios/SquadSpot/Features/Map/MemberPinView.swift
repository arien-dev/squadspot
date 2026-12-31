import SwiftUI

/// Monochrome liquid-glass pill for a member on the map. A live accent ring
/// pulses only when the fix is fresh (younger than two minutes).
struct MemberPinView: View {
    let member: MapMember
    let isSelected: Bool

    @Environment(\.colorScheme) private var scheme
    @State private var pulsing = false

    private var dotColor: Color {
        SquadTheme.statusColor(member.status, scheme: scheme)
    }

    var body: some View {
        VStack(spacing: 4) {
            ZStack {
                if member.isFresh {
                    Circle()
                        .stroke(SquadTheme.liveAccent(scheme), lineWidth: 2)
                        .frame(width: 46, height: 46)
                        .scaleEffect(pulsing ? 1.55 : 0.8)
                        .opacity(pulsing ? 0.0 : 0.85)
                        .animation(
                            .easeOut(duration: 1.4).repeatForever(autoreverses: false),
                            value: pulsing
                        )
                }

                Circle()
                    .fill(.ultraThinMaterial)
                    .frame(width: pinSize, height: pinSize)
                    .background(
                        Circle().fill(SquadTheme.surface(scheme).opacity(0.92))
                    )
                    .overlay(
                        Circle().strokeBorder(
                            member.status == .live
                                ? SquadTheme.liveAccent(scheme)
                                : SquadTheme.borderStrong(scheme),
                            lineWidth: isSelected ? 2 : 1.5
                        )
                    )
                Text(member.initials.isEmpty ? "?" : String(member.initials.prefix(2)))
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(SquadTheme.textPrimary(scheme))

                Circle()
                    .fill(dotColor)
                    .frame(width: 12, height: 12)
                    .overlay(Circle().strokeBorder(SquadTheme.surface(scheme), lineWidth: 2))
                    .offset(x: 16, y: 16)
            }
            .frame(width: 68, height: 68)

            if isSelected {
                Text(member.displayName)
                    .font(.squadCaption)
                    .foregroundStyle(SquadTheme.background(scheme))
                    .lineLimit(1)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(Capsule(style: .continuous).fill(SquadTheme.textPrimary(scheme)))
            }
        }
        .onAppear { pulsing = member.isFresh }
        .onChange(of: member.isFresh) { _, fresh in
            pulsing = fresh
        }
    }

    private var pinSize: CGFloat {
        isSelected ? 48 : 42
    }
}
