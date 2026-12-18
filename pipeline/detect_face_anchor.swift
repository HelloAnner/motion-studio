import Foundation
import Vision
import AppKit

struct Box: Codable {
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}

struct Point2D: Codable {
    let x: Double
    let y: Double
}

struct FaceReport: Codable {
    let image: String
    let faceCount: Int
    let faceAreaRatio: Double
    let faceBox: Box?
    let eyeCenter: Point2D?
}

func analyzeImage(path: String) -> FaceReport {
    guard let nsImage = NSImage(contentsOfFile: path),
          let cgImage = nsImage.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        return FaceReport(image: path, faceCount: 0, faceAreaRatio: 0, faceBox: nil, eyeCenter: nil)
    }

    let request = VNDetectFaceLandmarksRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    do {
        try handler.perform([request])
    } catch {
        return FaceReport(image: path, faceCount: 0, faceAreaRatio: 0, faceBox: nil, eyeCenter: nil)
    }

    guard let results = request.results, !results.isEmpty else {
        return FaceReport(image: path, faceCount: 0, faceAreaRatio: 0, faceBox: nil, eyeCenter: nil)
    }

    // Pick the largest prominent face (the speaker)
    let primary = results.max(by: { ($0.boundingBox.width * $0.boundingBox.height) < ($1.boundingBox.width * $1.boundingBox.height) })!
    let bb = primary.boundingBox // Vision coords: origin bottom-left, 0..1
    let area = Double(bb.width * bb.height)
    let cssBox = Box(
        x: (Double(bb.origin.x) * 100.0 * 100).rounded() / 100,
        y: ((1.0 - Double(bb.origin.y + bb.height)) * 100.0 * 100).rounded() / 100,
        w: (Double(bb.width) * 100.0 * 100).rounded() / 100,
        h: (Double(bb.height) * 100.0 * 100).rounded() / 100
    )

    // Compute eye-line center in top-left CSS percentage coordinates
    var eyeX = Double(bb.origin.x + bb.width * 0.5)
    var eyeYBottom = Double(bb.origin.y + bb.height * 0.62)

    if let landmarks = primary.landmarks,
       let leftEye = landmarks.leftEye, !leftEye.normalizedPoints.isEmpty,
       let rightEye = landmarks.rightEye, !rightEye.normalizedPoints.isEmpty {
        let allPts = leftEye.normalizedPoints + rightEye.normalizedPoints
        let avgLx = allPts.map { Double($0.x) }.reduce(0, +) / Double(allPts.count)
        let avgLy = allPts.map { Double($0.y) }.reduce(0, +) / Double(allPts.count)
        eyeX = Double(bb.origin.x) + avgLx * Double(bb.width)
        eyeYBottom = Double(bb.origin.y) + avgLy * Double(bb.height)
    }

    let eye = Point2D(
        x: (eyeX * 100.0 * 100).rounded() / 100,
        y: ((1.0 - eyeYBottom) * 100.0 * 100).rounded() / 100
    )

    return FaceReport(
        image: path,
        faceCount: results.count,
        faceAreaRatio: (area * 10000).rounded() / 10000,
        faceBox: cssBox,
        eyeCenter: eye
    )
}

let args = Array(CommandLine.arguments.dropFirst())
if args.isEmpty {
    fputs("Usage: detect_face_anchor <image1> [image2 ...]\n", stderr)
    exit(1)
}

let reports = args.map { analyzeImage(path: $0) }
let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted]
if let data = try? encoder.encode(reports), let json = String(data: data, encoding: .utf8) {
    print(json)
}
