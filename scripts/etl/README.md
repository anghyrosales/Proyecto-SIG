# ETL: ArcMap → Supabase

1. En ArcMap, exporten cada capa a shapefile con los **campos de la plantilla** del modelo común
   (`CODIGO, NOMBRE, TIPO, UNIDAD, EDIFICIO, PISO, …, GRUPO`) en **GCS_WGS_1984**.
2. Suban cada shapefile a la tabla de paso `carga.<capa>`.

   **Opción A: ogr2ogr (GDAL)**. La cadena de conexión está en Supabase → *Connect* → *Session pooler*.
   ```bash
   PG="PG:host=aws-0-xx.pooler.supabase.com port=5432 dbname=postgres user=postgres.xxxx password=SU_CLAVE"
   ogr2ogr -f PostgreSQL "$PG" ambiente.shp      -nln carga.ambiente      -lco GEOMETRY_NAME=geom -t_srs EPSG:4326 -overwrite
   ogr2ogr -f PostgreSQL "$PG" punto_interes.shp -nln carga.punto_interes -lco GEOMETRY_NAME=geom -t_srs EPSG:4326 -overwrite
   ogr2ogr -f PostgreSQL "$PG" via.shp           -nln carga.via           -lco GEOMETRY_NAME=geom -t_srs EPSG:4326 -overwrite
   ogr2ogr -f PostgreSQL "$PG" edificio.shp      -nln carga.edificio      -lco GEOMETRY_NAME=geom -t_srs EPSG:4326 -overwrite -nlt MULTIPOLYGON
   ```
   **Opción B: QGIS**. *Base de datos → Administrador de BD → Importar capa*, esquema `carga`, columna de geometría `geom`, SRID 4326, "convertir nombres a minúscula".

3. Abran el **SQL Editor** de Supabase y ejecuten `cargar_capas.sql` (solo los bloques de las capas que subieron).
4. Revisen los controles del final del archivo. Si un punto está a más de 10 m de su edificio, la base lo
   rechaza con un mensaje que dice la distancia: corrijan la coordenada o el código del edificio.

> La contraseña de la base **nunca** se sube a GitHub. Úsenla solo en su computadora.
