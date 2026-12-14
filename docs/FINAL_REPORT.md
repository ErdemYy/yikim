# Yıkım 1.0.0 teslim raporu

## Windows çıktıları

| Öğe | Tam yol |
| --- | --- |
| Çalıştırılabilir dosya | `C:\Users\Erdem\Documents\Yıkım\Release\Yikim.exe` |
| NSIS x64 kurulumu | `C:\Users\Erdem\Documents\Yıkım\Release\Yikim-Setup.exe` |
| Çok çözünürlüklü ikon | `C:\Users\Erdem\Documents\Yıkım\Release\Yikim.ico` |
| Masaüstü kısayolu | `C:\Users\Erdem\Desktop\Yıkım.lnk` |

Kısayolun hedefi yukarıdaki EXE'dir. Başlangıç dizini `C:\Users\Erdem\Documents\Yıkım\Release` ve simgesi `Yikim.ico,0` olarak geri okundu. Uygulama gerçek masaüstü kısayolundan başlatıldı. NSIS dosyası derlendi. Kurulum paketi ayrı bir temiz Windows profiline kurulmadı. Dağıtım paketleri imzasızdır ve sistemde WebView2 Runtime gerekir.

## Uygulama

- Tauri 2 ve Rust, Windows penceresini, pencere konumu ve boyutunu ve sistem tepsisini yönetir. React, TypeScript ve Vite arayüzü sağlar.
- Rapier 3D WASM 60 Hz sabit zaman adımı, interpolasyon, CCD, gövde uyku durumu ve eklemler kullanır. Zaman altı hız, duraklatma ve tek adım ile denetlenir.
- Beton, tuğla, ahşap, metal, cam, taş ve seramik kendi PBR görünümüne ve simülasyon özelliklerine sahiptir. Dışbükey Voronoi parçaları bağımsız gövdeler olur. Enkaz, instanced kırıntılar ve GLSL tozu ile tamamlanır.
- Seçme, tutma, itme, düşürme, darbe, rüzgâr, yerçekimi, silme ve inşa araçları eklendi. İnşa modu çoklu seçim, dönüşüm, ızgara ve yüzeye yapışma, hizalama ve eklem bağlama sunar.
- Dokuz hazır yapı vardır. Blok ve ahşap kuleleri, tuğla ve domino duvarlarını, cam pavyonu, minyatür köprüyü, heykeli, seramik koleksiyonunu ve denge kulesini kapsar.
- Sekiz deney senaryosu İlk Yıkım, Domino, Çarpışma Laboratuvarı, Yerçekimi Odası, Cam Dünyası, Ahşap Atölyesi, Enkaz Alanı ve Boş Stüdyo'dur. Dört ortam, nesneleri koruyarak değiştirilebilir.
- Yörünge, serbest, sabit, sinema ve enkaz takip kameraları vardır. Kısa görsel tekrar, başlangıca dönüş ve fizik durumunu yeniden yükleyen anlık görüntü bulunur.
- Yerel WAV sesleri temaslara tepki verir. Ses motoru malzeme varyasyonu, yoğunluk ve stereo konumlandırma kullanır. Dört ses kanalı ayarlanabilir.
- Three.js WebGL2, ACES ton eşleme, yerel HDRI, gölgeler ve profil bazlı GTAO kullanır. Ultra sinemada alan derinliği ve kontrollü renk işleme uygulanır.
- Türkçe ve İngilizce arayüz, yerel kayıt kütüphanesi, sürümlü JSON, otomatik taslak, PNG çıktı ve dört kalite profili bulunur.
- İkon, Three.js'de uygulamanın beton PBR haritaları, dışbükey parçalanma hücreleri ve ayrı bir stüdyo ışık düzeniyle oluşturuldu. `src-tauri/icons` dizininde dokuz PNG boyutu ve yedi çözünürlüklü Windows ICO vardır.

## Doğrulama

- TypeScript denetimi, Vite üretim derlemesi, Rust release derlemesi ve NSIS paketleme tamamlandı.
- Rapier doğrulamasında 12 birimden bırakılan 0,9 birimlik küp zeminde yaklaşık **0,44993** merkez yüksekliğine oturdu. Sıfır yerçekiminde yükseklik korundu. Çarpışma testinde duran hedef, Z yönünde yaklaşık **5,15** birim ilerledi. Başlangıç kulesi üç simülasyon saniyesi boyunca ayakta kaldı. Darbe, yedi geçerli enkaz gövdesi üretti.
- 180 dinamik taşla 240 adımlı ayrı Rapier ölçümünde ortalama **3,44 ms/adım** görüldü. Ölçüme çizim dahil değildir. Normal Windows penceresinin varsayılan Yüksek profilinde arayüz göstergesinde anlık **41–49 FPS** görüldü. Uzun süreli kare-zamanı takibi, tüm sahnelerde ve donanımlarda 60 FPS ya da 4K performansı ölçülmedi.
- Tarayıcı bütünleştirme denetimi tek adımı, başlatma ve duraklatmayı, sıfırlamayı, 0,25× zamanı, enkaz üretimini, modül yerleştirmeyi, sahne kaydı ve açmayı, JSON gidiş dönüşünü, PNG indirmeyi, dört grafik profili arasında geçişi, dil değişimini ve sinemada arayüzün gizlenmesini kapsadı.
- Windows uygulamasında gerçek pencere ve başlık simgesi, yerel `tauri.localhost` içeriği, darbe sonrası **7 enkaz**, duraklatma, tam ekran ve F11 ile dönüş görüldü. PNG dosyasının Windows İndirilenler klasörüne yazıldığı doğrulandı. Kısayol hedefi ve ikon yolu COM üzerinden okundu.

## Sınırlar

Parçalanma, minyatürler için dışbükey hücreler ve kurgusal eşikler kullanır. Metal için görsel bükülme ve elastik-plastik model uygulanmadı. Toz, gölgeli hacimsel akış modeli yerine GPU parçacıklarıyla çizilir. Görsel geçmiş yaklaşık sekiz saniye tutar. Anlık görüntü mevcut fizik durumundan yeniden simülasyon başlatır. Deterministik geri sarma ve video dışa aktarma uygulanmadı. Ses çeşitleri için dinleme oturumu ve ekran kartları arası karşılaştırma yapılmadı.

[Windows varsayılan sahne](screenshots/varsayilan-windows.png) · [Windows PNG çıktısı](screenshots/png-windows.png) · [Darbe](screenshots/darbe.png) · [İnşa](screenshots/insa.png) · [Sinema](screenshots/sinema.png)
