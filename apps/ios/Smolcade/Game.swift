import Foundation

/// One entry of games.json, which crates/web/bundle.mjs writes from crates/web/games.js.
struct Game: Decodable, Identifiable {
    enum Hold: String, Decodable { case sideways, either }

    let name: String
    let title: String
    let about: String
    let picture: String?
    let hold: Hold?
    let featured: Bool?
    /// Rows of: what it does, keys and mouse, touch.
    let controls: [[String]]

    var id: String { name }

    static let all: [Game] = {
        do {
            let url = WebFiles.folder.appending(path: "games.json")
            let games = try JSONDecoder().decode([Game].self, from: Data(contentsOf: url))
            return games.filter { $0.featured == true } + games.filter { $0.featured != true }
        } catch {
            // The file is part of the app, so this is a mistake in the build.
            fatalError("games.json: \(error)")
        }
    }()
}
