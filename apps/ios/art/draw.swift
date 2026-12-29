// Draws the icon and the wordmark, which is also the launch screen, into Assets.xcassets.
// Run: swift apps/ios/art/draw.swift
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let assets = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../Smolcade/Assets.xcassets").standardized
let colors: [Character: UInt32] = [
    "k": 0x101820,  // the background of the small games
    "d": 0x0A0F14, "w": 0xF1F5F9, "c": 0x4CC9F0, "b": 0x2A8FB3, "y": 0xFFB703, "o": 0xD98E00, "p": 0xF72585,
]

// An arcade machine with a face on its screen.
let machine = """
    ....................
    ....yyyyyyyyyyyy....
    ....yyyyyyyyyyyy....
    ....oooooooooooo....
    ....cddddddddddc....
    ....cddddddddddc....
    ....cddwddddwddc....
    ....cddwddddwddc....
    ....cddddddddddc....
    ....cddwddddwddc....
    ....cdddwwwwdddc....
    ....cddddddddddc....
    ....cccccccccccc....
    ...cccpcccccccccc...
    ..ccccpccccycpcccc..
    ..bbbbbbbbbbbbbbbb..
    ...bbbbbbbbbbbbbb...
    ....bbbbbbbbbbbb....
    ....bbbbbbbbbbbb....
    ....................
    """

// Small letters for the wordmark, five rows high, with two more for the tall ones.
let alphabet: [Character: [String]] = [
    "s": ["....", "....", ".###", "#...", ".##.", "...#", "###."],
    "m": [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
    "o": ["....", "....", ".##.", "#..#", "#..#", "#..#", ".##."],
    "l": ["#", "#", "#", "#", "#", "#", "#"],
    "c": ["....", "....", ".###", "#...", "#...", "#...", ".###"],
    "a": ["....", "....", ".##.", "...#", ".###", "#..#", ".###"],
    "d": ["...#", "...#", ".###", "#..#", "#..#", "#..#", ".###"],
    "e": ["....", "....", ".##.", "#..#", "####", "#...", ".###"],
]
let word = (0..<7).map { row in
    zip("smolcade", "wwwwcccc").map { letter, color in
        alphabet[letter]![row].map { $0 == "#" ? String(color) : "." }.joined()
    }.joined(separator: ".")
}

func write(_ rows: [String], cell: Int, edge: Int = 0, back: Character? = nil, to path: String) {
    let (width, height) = (rows[0].count * cell + 2 * edge, rows.count * cell + 2 * edge)
    let context = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        // An icon for the App Store may not have an alpha channel.
        bitmapInfo: (back == nil ? CGImageAlphaInfo.premultipliedLast : .noneSkipLast).rawValue)!
    func fill(_ name: Character, _ box: CGRect) {
        let rgb = colors[name]!
        context.setFillColor(
            red: CGFloat(rgb >> 16 & 255) / 255, green: CGFloat(rgb >> 8 & 255) / 255, blue: CGFloat(rgb & 255) / 255, alpha: 1)
        context.fill(box)
    }
    if let back { fill(back, CGRect(x: 0, y: 0, width: width, height: height)) }
    for (y, row) in rows.enumerated() {
        for (x, name) in row.enumerated() where name != "." {
            fill(name, CGRect(x: edge + x * cell, y: height - edge - (y + 1) * cell, width: cell, height: cell))
        }
    }
    let url = assets.appending(path: path)
    let file = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(file, context.makeImage()!, nil)
    guard CGImageDestinationFinalize(file) else { fatalError("could not write \(url.path)") }
}

func folder(_ name: String, _ contents: String) throws {
    let url = assets.appending(path: name)
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    let info = #""info": { "author": "xcode", "version": 1 }"#
    try "{\n  \(contents.isEmpty ? "" : contents + ",\n  ")\(info)\n}\n"
        .write(to: url.appending(path: "Contents.json"), atomically: true, encoding: .utf8)
}

func color(_ name: String, _ key: Character) throws {
    let hex = String(format: "%06X", colors[key]!)
    let parts = stride(from: 0, to: 6, by: 2).map { "0x" + hex.dropFirst($0).prefix(2) }
    try folder(
        "\(name).colorset",
        """
        "colors": [{ "idiom": "universal", "color": { "color-space": "srgb", "components":
            { "red": "\(parts[0])", "green": "\(parts[1])", "blue": "\(parts[2])", "alpha": "1.000" } } }]
        """)
}

try folder("", "")
try color("Back", "k")
try color("Accent", "c")
try folder(
    "AppIcon.appiconset",
    #""images": [{ "filename": "icon.png", "idiom": "universal", "platform": "ios", "size": "1024x1024" }]"#)
// 20 cells of 51 pixels are 1020, so there are 2 more on each side.
write(machine.split(separator: "\n").map(String.init), cell: 51, edge: 2, back: "k", to: "AppIcon.appiconset/icon.png")
let sizes = 1...3
let images = sizes.map { #"{ "filename": "wordmark@\#($0)x.png", "idiom": "universal", "scale": "\#($0)x" }"# }
try folder("Wordmark.imageset", "\"images\": [\(images.joined(separator: ", "))]")
for size in sizes { write(word, cell: 4 * size, to: "Wordmark.imageset/wordmark@\(size)x.png") }
