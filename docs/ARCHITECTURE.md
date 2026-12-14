# Mimari

- React, denetimleri ve raporlanan simülasyon durumunu çizer. Dünya Rapier'de, çerçeve çizimi Three.js'de tutulur.
- `src/engine/studio.ts` araçları, inşa işlemlerini, çalışma modlarını, kayıt anlarını ve kamera hedefini yönetir.
- `src/scenes.ts` ortak nesne ve hazır sahne tanımlarını içerir. Fizik, ortam ve arayüz aynı nesne kimliklerine dayanır.
- `src/storage.ts` sürüm 1 JSON'u doğrular. İçe aktarma 2,5 MB, sahne 320 gövde ve kayıt kütüphanesi 12 sahneyle sınırlıdır.
- Anlık görüntü fizik durumunu saklar. Görsel tekrar yaklaşık sekiz saniyelik poz tamponunu kullanır ve canlı Rapier dünyasını korur.
- Tauri, WebView2'yi, pencere durumunu ve sistem tepsisini yönetir. Pencere yetkileri tam ekran, her zaman üstte ve varsayılan Tauri çekirdek komutlarıyla sınırlandırılmıştır.
