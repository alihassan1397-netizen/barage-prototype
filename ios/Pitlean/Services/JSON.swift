import Foundation

/// A loose JSON value. The web app keeps each rider's data (bikes, rides, settings) as one JSON document in
/// app_state.data; the iPhone app edits only the parts it knows and keeps everything else exactly as it was.
enum JSON: Codable, Equatable {
    case null
    case bool(Bool)
    case num(Double)
    case str(String)
    case arr([JSON])
    case obj([String: JSON])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let b = try? c.decode(Bool.self) { self = .bool(b) }
        else if let n = try? c.decode(Double.self) { self = .num(n) }
        else if let s = try? c.decode(String.self) { self = .str(s) }
        else if let a = try? c.decode([JSON].self) { self = .arr(a) }
        else { self = .obj(try c.decode([String: JSON].self)) }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let b): try c.encode(b)
        case .num(let n):
            if n.isFinite, n == n.rounded(), abs(n) < 9e15 { try c.encode(Int64(n)) } else { try c.encode(n.isFinite ? n : 0) }
        case .str(let s): try c.encode(s)
        case .arr(let a): try c.encode(a)
        case .obj(let o): try c.encode(o)
        }
    }

    subscript(key: String) -> JSON {
        get { if case .obj(let o) = self { return o[key] ?? .null }; return .null }
        set {
            var o: [String: JSON] = [:]
            if case .obj(let cur) = self { o = cur }
            o[key] = newValue
            self = .obj(o)
        }
    }

    var string: String? { if case .str(let s) = self { return s }; return nil }
    var double: Double? {
        switch self {
        case .num(let n): return n
        case .str(let s): return Double(s)
        case .bool(let b): return b ? 1 : 0
        default: return nil
        }
    }
    var num: Double { double ?? 0 }
    var bool: Bool {
        switch self {
        case .bool(let b): return b
        case .num(let n): return n != 0
        default: return false
        }
    }
    var array: [JSON] { if case .arr(let a) = self { return a }; return [] }
    var isNull: Bool { if case .null = self { return true }; return false }

    init(_ s: String) { self = .str(s) }
    init(_ n: Double) { self = .num(n) }
    init(_ n: Int) { self = .num(Double(n)) }
}
