-- Package hours (GLOSSARY.md): when each package may start, per weekday.
-- JSON, Monday first, seven entries of {"from":"08:00","until":"12:00"} or
-- null for closed. NULL for the whole column means any time the studio is
-- open, which is every existing package: nothing changes until staff set them.
ALTER TABLE packages ADD COLUMN package_hours TEXT;
