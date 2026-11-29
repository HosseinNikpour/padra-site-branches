-- ظرفیت واقعی بازی‌ها از عدد داخل متن «ظرفیت» (مثلاً «۴ تا ۲۶ نفر» ← ۲۶) تنظیم می‌شود؛
-- قبلاً maxPlayers همیشه ۱۰ (پیش‌فرض) می‌ماند و نوبت‌ها ظرفیت اشتباه نشان می‌دادند.
UPDATE "Game" AS g
SET "maxPlayers" = m.mx
FROM (
  SELECT g2."id" AS id, MAX((x.n)[1]::int) AS mx
  FROM "Game" g2,
  LATERAL regexp_matches(
    translate(g2."capacity", '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'),
    '\d+', 'g'
  ) AS x(n)
  GROUP BY g2."id"
) AS m
WHERE g."id" = m.id AND m.mx BETWEEN 1 AND 500;

-- قانون‌های هفتگی که فقط به‌خاطر مقدار پیش‌فرض (۱۰ و ۱۰) ذخیره شده بودند، از بازی ارث می‌برند
UPDATE "AvailabilityRule" AS r
SET "capacity" = NULL, "maxPlayers" = NULL
FROM "Game" AS g
WHERE r."gameId" = g."id" AND r."capacity" = 10 AND r."maxPlayers" = 10 AND g."maxPlayers" <> 10;
