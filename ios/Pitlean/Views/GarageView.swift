import SwiftUI

struct GarageList: View {
    @EnvironmentObject var store: Store
    @State private var adding = false
    @State private var confirmDelete: Bike?

    var body: some View {
        VStack(spacing: 10) {
            ForEach(store.bikes) { b in
                HStack(spacing: 12) {
                    BikePhoto(bike: b).frame(width: 84, height: 60).clipShape(RoundedRectangle(cornerRadius: 10))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b.name).font(PL.bodyBold(17)).foregroundStyle(PL.ink)
                        Text([b.year, b.make, b.model].filter { !$0.isEmpty }.joined(separator: " ")).font(PL.body(13)).foregroundStyle(PL.mut)
                        let rs = store.rides.filter { $0.bike == b.id }
                        Text("\(rs.count) rides · \(Fmt.km(rs.reduce(0) { $0 + $1.km })) km").font(PL.body(13)).foregroundStyle(PL.dim)
                    }
                    Spacer()
                    if store.currentBikeId == b.id {
                        Text("RIDING").font(PL.cond(12)).tracking(1).foregroundStyle(PL.acc)
                    }
                }
                .padding(12)
                .background(PL.card, in: RoundedRectangle(cornerRadius: 14))
                .contextMenu {
                    Button("Ride this bike") { Task { await store.setCurrentBike(b.id) } }
                    Button("Delete bike", role: .destructive) { confirmDelete = b }
                }
            }
            Button { adding = true } label: { Label("Add bike", systemImage: "plus") }.buttonStyle(GhostButton())
        }
        .sheet(isPresented: $adding) { AddBike() }
        .confirmationDialog("Delete \(confirmDelete?.name ?? "") and everything logged on it?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Delete", role: .destructive) { if let b = confirmDelete { Task { await store.deleteBike(b.id) } } }
        }
    }
}

struct BikePhoto: View {
    let bike: Bike
    var body: some View {
        Group {
            if let img = dataImage(bike.photo) { Image(uiImage: img).resizable().scaledToFill() }
            else if bike.photo.hasPrefix("https://"), let u = URL(string: bike.photo) {
                AsyncImage(url: u) { $0.resizable().scaledToFill() } placeholder: { Color(css: bike.color) ?? PL.bg2 }
            } else if let p = Bundle.main.path(forResource: "bike-default", ofType: "webp"), let i = UIImage(contentsOfFile: p) {
                Image(uiImage: i).resizable().scaledToFit().padding(4).background(PL.bg2)
            } else { Color(css: bike.color) ?? PL.bg2 }
        }
    }
}

struct AddBike: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var make = ""
    @State private var model = ""
    @State private var year = ""
    @State private var nick = ""
    @State private var color = Color(hex: 0xc8873e)
    @State private var err = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Make (e.g. Yamaha)", text: $make)
                    TextField("Model (e.g. MT-07)", text: $model)
                    TextField("Year", text: $year).keyboardType(.numberPad)
                    TextField("Nickname (optional)", text: $nick)
                    ColorPicker("Colour", selection: $color, supportsOpacity: false)
                }
                if !err.isEmpty { Text(err).foregroundStyle(PL.acc) }
            }
            .scrollContentBackground(.hidden)
            .background(PL.bg)
            .navigationTitle("Add bike")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let mk = make.trimmingCharacters(in: .whitespaces), md = model.trimmingCharacters(in: .whitespaces)
                        guard !mk.isEmpty, !md.isEmpty else { err = "Enter the make and the model."; return }
                        Task { await store.addBike(make: mk, model: md, year: year, nick: nick.trimmingCharacters(in: .whitespaces), color: hex(color)); dismiss() }
                    }
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func hex(_ c: Color) -> String {
        let u = UIColor(c); var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        u.getRed(&r, green: &g, blue: &b, alpha: &a)
        return String(format: "#%02x%02x%02x", Int(max(0, min(1, r)) * 255), Int(max(0, min(1, g)) * 255), Int(max(0, min(1, b)) * 255))
    }
}
