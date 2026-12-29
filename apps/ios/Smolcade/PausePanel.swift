import SwiftUI

/// Covers the game while it is paused, or after iOS has ended it.
struct PausePanel: View {
    let game: Game
    let stopped: Bool
    let resume: () -> Void
    let restart: () -> Void
    let leave: () -> Void

    var body: some View {
        GeometryReader { space in
            let wide = space.size.width > space.size.height
            let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 32)) : AnyLayout(VStackLayout(spacing: 28))
            layout {
                VStack(alignment: .leading, spacing: 12) {
                    Text(stopped ? "iOS stopped the game" : "Paused")
                        .font(.title2.bold())
                        .accessibilityAddTraits(.isHeader)
                    if !stopped {
                        Button(action: resume) { Label("Continue", systemImage: "play.fill").frame(maxWidth: .infinity) }
                            .buttonStyle(.borderedProminent)
                            .foregroundStyle(.black)
                    }
                    Button(action: restart) { Label("Start again", systemImage: "arrow.counterclockwise").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered)
                    Button(action: leave) { Label("All games", systemImage: "square.grid.2x2").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered)
                    Text(stopped ? "It could not be saved." : "Starting again or leaving ends this game. It cannot be saved.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .controlSize(.large)
                .frame(maxWidth: wide ? 260 : .infinity)
                HowToPlay(game: game)
            }
            .frame(maxWidth: wide ? 760 : 420)
            .padding(20)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(Color.black.opacity(0.94).ignoresSafeArea())
    }
}

private struct HowToPlay: View {
    let game: Game

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("How to play \(game.title)")
                    .font(.headline)
                    .accessibilityAddTraits(.isHeader)
                Text(game.about)
                ForEach(game.controls, id: \.self) { row in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(row[0]).foregroundStyle(.secondary)
                        Text(row.last ?? "")
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .font(.subheadline)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
    }
}
