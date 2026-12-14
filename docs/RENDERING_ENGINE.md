# Görüntüleme motoru

Three.js WebGL2 üzerindeki materyaller, paketlenmiş CC0 renk, OpenGL normal, pürüzlülük ve mevcut olduğunda metaliklik ve AO haritalarını kullanır. Uzun beton parçalarında desen ölçeği yüzey boyutuna göre hesaplanır. Cam için fiziksel iletim ve kırılma indisi kullanılır.

Dört ortam prosedürel geometri ve yerel HDRI yansımalarını birleştirir. Ana ışık, yarım küre dolgu, noktasal ışıklar, ACES ton eşleme ve profil bazlı gölgeler uygulanır. Yüksek ve Ultra, GTAO kullanır. Ultra sinema kamerası hafif alan derinliği ekler. Bütün grafik profilleri aynı fizik durumundan beslenir.

Toz shader'ı, renkli gürültü ve yumuşak yoğunluk alanlarını birleştirir. Parçacık boyutu perspektifle değişir. Görünümdeki parçacık yoğunluğu görsel bütçeye bağlıdır. PNG yakalama, aynı kamerayı ve fizik pozunu koruyarak düzenleme öğelerini geçici olarak gizler.
