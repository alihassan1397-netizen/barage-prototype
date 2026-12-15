import Foundation
import Supabase

/// Same Supabase project as pitlean.com (publishable key: public on purpose, row level security protects the data).
enum Backend {
    static let url = URL(string: "https://qqylrwhldagfibiongkf.supabase.co")!
    static let key = "sb_publishable_qP5hJ0scDMdpzKpIVD6Dug_7aAMvpGV"
    static let client = SupabaseClient(supabaseURL: url, supabaseKey: key)
    static let mediaPrefix = url.absoluteString + "/storage/v1/object/public/media/"

    static func iso(_ d: Date = Date()) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: d)
    }
}

enum PLError: LocalizedError {
    case msg(String)
    var errorDescription: String? { if case .msg(let m) = self { return m }; return nil }
}

/// Turns Supabase errors into short sentences for the rider.
func friendly(_ e: Error) -> String {
    let s = (e as? LocalizedError)?.errorDescription ?? e.localizedDescription
    let l = s.lowercased()
    if l.contains("invalid login") { return "That email or password is not right." }
    if l.contains("expired") || l.contains("invalid") && l.contains("otp") || l.contains("token has expired") { return "That code is wrong or expired. Ask for a new one." }
    if l.contains("rate limit") || l.contains("security purposes") { return "Too many tries. Wait a minute and try again." }
    if l.contains("offline") || l.contains("network") || l.contains("not connected") { return "No internet connection." }
    return s
}
