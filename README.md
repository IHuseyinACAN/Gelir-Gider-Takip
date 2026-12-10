# Borç & Ödeme (Minimalist PWA)

Sade, hızlı ve kurulum gerektirmeyen kişisel borç ve ödeme takip uygulaması.

## Özellikler

- **Borç Özeti:** Üst kartta kalan borcu, toplam borcu ve toplam ödemeyi anlık gösterir.
- **Hızlı Kayıt:** Borç / Ödeme seçimi, tutar (`₺`), ne için olduğunu belirten açıklama alanı ve isteğe bağlı not alanı içerir.
- **Filtreleme & Geri Alma:** Tümü / Borç / Ödeme filtreleri ve yanlışlıkla silinen kayıtlar için 4,5 saniyelik "Geri Al" bildirimi sunar.
- **Excel, PDF ve Dosya Paylaşımı:** Kayıtları `.xlsx` (Excel) ve `.pdf` raporu olarak indirir; `.json` kayıt dosyası olarak paylaşabilir ve paylaşılan dosyaları mevcut verilere ekleyebilir.
- **Yerel Saklama & Çevrimdışı Çalışma:** Veriler tarayıcıda (`localStorage`) saklanır; ek sunucu veya veritabanı gerektirmez.

## Bilgisayarda Çalıştırma

Proje klasöründe Python ile yerel sunucu başlatın:

```powershell
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın.
