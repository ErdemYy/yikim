# Parçalanma

Parçalanma sistemi, nesnenin dışbükey hacmini deterministik tohumların dik orta düzlemleriyle klipler. Orijinal kabuğa ve yeni iç yüzeylere farklı malzeme grupları atanır. Ahşap tohumlarının uzaklık metriği damara göre ağırlıklandırılır. Cam daha çok hücreye ayrılır. Metal gövdelerde bağlantı ayrılması ve rijit cisim davranışı kullanılır.

Her büyük parça, biraz daraltılmış dışbükey bir Rapier collider ile oluşturulur. Parça ana gövdenin doğrusal ve açısal momentumunu devralır ve temastan yönlü bir itme alır. Küçük kırıntılar instanced mesh, toz GPU nokta shader'ı kullanır. Hız ve impuls birlikte eşik kontrolünden geçer. Bir fizik adımındaki yeni kırılma sayısı ve etkin rijit gövde bütçesi sınırlıdır.
