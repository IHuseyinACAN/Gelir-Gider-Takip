# Gelir & Gider (Minimalist PWA)

Sade, hızlı ve kurulum gerektirmeyen kişisel gelir-gider takip uygulaması.

## Özellikler

- **Net Bakiye Özeti:** Üst kartta net bakiye, toplam gelir ve toplam gideri anlık gösterir.
- **Hızlı Kayıt:** Gelir / Gider seçimi, tutar (`₺`), ne için olduğunu belirten açıklama alanı ve isteğe bağlı not alanı içerir.
- **Filtreleme & Geri Alma:** Tümü / Gelir / Gider filtreleri ve yanlışlıkla silinen kayıtlar için 4,5 saniyelik "Geri Al" bildirimi sunar.
- **Yerel Saklama & Çevrimdışı Çalışma:** Veriler tarayıcıda (`localStorage`) saklanır; ek sunucu veya veritabanı gerektirmez.

## Bilgisayarda Çalıştırma

Proje klasöründe Python ile yerel sunucu başlatın:

```powershell
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın.

## Telefona Uygulama Gibi Kurma (PWA)

1. Telefon ve bilgisayar aynı Wi-Fi ağındayken bilgisayarın yerel IP adresinden (ör. `http://192.168.1.25:8080`) veya HTTPS üzerinden yayınladığınız bir adresten uygulamayı açın.
2. **Android (Chrome):** Sağ üst menüden **Ana ekrana ekle / Uygulamayı yükle** seçeneğine dokunun.
3. **iPhone (Safari):** Paylaş simgesine dokunup **Ana Ekrana Ekle** seçeneğini seçin.
