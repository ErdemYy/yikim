# Fizik motoru

Rapier 3D WebAssembly, 1/60 saniyelik adımlarla ilerler. Accumulator zaman ölçeğini uygular ve çerçeve başına fizik işini sınırlar. Önceki ve güncel pozlar, çizimde doğrusal konum ve küresel kuaterniyon interpolasyonuna girer. Duraklatma sırasında kamera ve arayüz çalışır. Tek adım, tam bir fizik döngüsü uygular.

Dinamik, sabit ve konum tabanlı kinematik gövdeler desteklenir. Kütle collider hacminden ve malzemenin normalize edilmiş yoğunluğundan hesaplanır. Hızlı dinamik cisimlerde CCD etkindir. Küre, silindir ve küboid basit collider kullanır. Rampa, taş ve enkaz için uygun dışbükey collider hesaplanır.

Tutma aracı kinematik işaretçi ve Rapier yay eklemi kullanır. İtme ve darbe, temas noktasında momentum uygular. Rüzgâr, gövde kütlesine ve malzemeye bağlı ölçeklenir. Bağlantılar Rapier sabit eklemleri olarak çalışır. Temas kuvvetinden ve göreli hızdan türetilen oyun içi eşikte eklem ayrılır.
