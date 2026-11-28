# AURA — Sistema de Gestión de Citas de Depilación Láser

AURA es una aplicación web para la gestión de citas y operaciones de un centro de depilación láser. Permite organizar la información de los clientes, administrar sus sesiones de tratamiento, controlar las reservas y gestionar información operativa desde una interfaz web.

El sistema está desarrollado con **FastAPI, React, TypeScript y PostgreSQL**, con una arquitectura cliente-servidor, comunicación mediante API REST y actualizaciones en tiempo real mediante WebSockets.

> **Tipo de proyecto:** Aplicación web de gestión interna.

## 1. Funcionalidades principales

### Gestión de clientes y tratamientos
- Administración de la información de los clientes.
- Gestión de sesiones de depilación láser.
- Seguimiento del historial de tratamientos.
- Control de sesiones realizadas y pendientes.
- Gestión de la información asociada a cada tratamiento.

### Gestión de citas
- Registro y administración de citas.
- Consulta de las citas programadas.
- Gestión de reprogramaciones.
- Aplicación de reglas de negocio para los intervalos entre sesiones.
- Control del límite de sesiones por tratamiento.

El sistema contempla reglas de negocio como la reprogramación de sesiones respetando un intervalo de 21 días y un máximo de 12 sesiones por tratamiento.

### Gestión de tasas de cambio BCV
- Consulta y actualización de la tasa de cambio BCV.
- Sincronización automática mediante una fuente externa configurable.
- Configuración de horarios de actualización.
- Conservación de la última tasa disponible cuando ocurre un fallo de sincronización.
- Protección de las tasas cargadas manualmente por el administrador durante el día.

### Auditoría y actualizaciones en tiempo real
- Registro de cambios relevantes en el sistema.
- Almacenamiento de eventos en el registro de auditoría (`audit_log`).
- Notificaciones de cambios mediante WebSockets.
- Actualización de las pantallas abiertas cuando se producen cambios relevantes.

## 2. Cómo ejecutar el proyecto

### Requisitos

- Python y pip.
- Node.js y npm.
- PostgreSQL, mediante Supabase o una instancia local.
- Docker y Docker Compose (opcional, para ejecutar el entorno completo).
- Una cuenta de Supabase si se utiliza PostgreSQL administrado.

### 2.1. Clonar el repositorio

```bash
git clone https://github.com/sarahandreina1512/Laser-system.git
cd Laser-system
```

### 2.2. Configurar las variables de entorno

El proyecto incluye un archivo `.env.example` como referencia para configurar las variables de entorno.

Existen dos alternativas:

- **Con Docker:** configurar `.env` en la raíz del proyecto.
- **Sin Docker:** configurar `backend/.env`.

#### Configuración con Supabase

1. Abre tu proyecto en Supabase.
2. Entra en la opción **Connect**.
3. Obtén las cadenas de conexión de PostgreSQL:
   - Transaction pooler: puerto `6543`.
   - Session pooler: puerto `5432`.
4. Configura las siguientes variables:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión mediante Transaction Pooler |
| `DIRECT_URL` | Conexión directa mediante Session Pooler para migraciones |

El backend admite cadenas de conexión `postgresql://` de Supabase y las adapta a `asyncpg`, incluyendo la configuración necesaria para SSL y el uso del pooler.

Consulta `.env.example` para conocer las demás variables requeridas.

### 2.3. Crear las tablas de la base de datos

Desde el directorio del backend:

```bash
cd backend
alembic upgrade head
```

Las migraciones de Alembic crean y actualizan la estructura de la base de datos.

La migración `0003` habilita Row Level Security (RLS) en las tablas para impedir que la clave anónima de Supabase acceda directamente a ellas. La API realiza las operaciones utilizando la conexión configurada para el propietario de las tablas.

### 2.4. Crear el primer administrador

Desde el directorio `backend`:

```bash
python -m scripts.seed admin <clave_de_8_o_mas_caracteres>
```

Este comando permite crear el primer usuario administrador del sistema.

### 2.5. Ejecutar con Docker

Desde la raíz del repositorio:

```bash
cp .env.example .env
docker compose up --build
```

Una vez iniciados los servicios:

- Aplicación: `http://localhost:8080`
- Documentación de la API: `http://localhost:8080/api/docs`

### 2.6. Ejecutar sin Docker

**Backend**

```bash
cd backend

pip install -r requirements.txt
alembic upgrade head

uvicorn app.main:app --reload
```

El backend estará disponible en:

```text
http://localhost:8000
```

**Frontend**

En otra terminal:

```bash
cd frontend

npm install
npm run dev
```

El frontend se ejecutará mediante Vite y utilizará el proxy configurado para comunicarse con el backend en `http://localhost:8000`, incluyendo las conexiones WebSocket.

### 2.7. Utilizar PostgreSQL local

Si prefieres utilizar una instancia local de PostgreSQL en lugar de Supabase, el proyecto incluye un perfil de Docker Compose para iniciar la base de datos:

```bash
docker compose --profile local-db up
```

Configura `DATABASE_URL` para apuntar al servicio local:

```text
postgresql+asyncpg://aura:aura@db:5432/aura
```

Después, ejecuta las migraciones desde `backend`:

```bash
alembic upgrade head
```

## 3. Cómo se construyó

### Tecnologías utilizadas

#### Backend

| Tecnología | Uso |
|---|---|
| Python | Lenguaje del backend |
| FastAPI | Framework para construir la API REST |
| SQLAlchemy 2.0 | ORM y acceso asíncrono a la base de datos |
| asyncpg | Driver asíncrono de PostgreSQL |
| Alembic | Control de versiones y migraciones de base de datos |
| PostgreSQL | Persistencia de datos |
| WebSockets | Comunicación y actualizaciones en tiempo real |
| Pytest | Pruebas automatizadas del backend |

#### Frontend

| Tecnología | Uso |
|---|---|
| React 18 | Construcción de interfaces |
| TypeScript | Tipado estático y mantenibilidad |
| Vite | Servidor de desarrollo y herramienta de compilación |
| Tailwind CSS | Estilos y diseño de componentes |
| TanStack Query | Gestión de consultas y datos del servidor |
| Zustand | Gestión del estado global |
| Axios | Comunicación HTTP con el backend |
| Playwright | Pruebas end-to-end |

#### Infraestructura y herramientas

| Tecnología | Uso |
|---|---|
| Docker | Contenedorización de servicios |
| Docker Compose | Orquestación del entorno de desarrollo |
| Supabase | Servicio administrado de PostgreSQL |
| Git | Control de versiones |

### Arquitectura del sistema

AURA utiliza una arquitectura cliente-servidor con responsabilidades separadas entre frontend, backend y base de datos.

```text
                 ┌──────────────────────────┐
                 │       React 18           │
                 │     TypeScript + Vite    │
                 │                          │
                 │ TanStack Query / Zustand │
                 └────────────┬─────────────┘
                              │
                     HTTP / WebSockets
                              │
                 ┌────────────▼─────────────┐
                 │        FastAPI           │
                 │                          │
                 │      API REST            │
                 │     Lógica de negocio    │
                 │     Servicios            │
                 └────────────┬─────────────┘
                              │
                       SQLAlchemy 2.0
                              │
                 ┌────────────▼─────────────┐
                 │       PostgreSQL         │
                 │                          │
                 │     Base de datos        │
                 │     Migraciones Alembic  │
                 └──────────────────────────┘
```

### Decisiones técnicas

**1. Backend asíncrono**

FastAPI y SQLAlchemy 2.0 con `asyncpg` permiten trabajar con operaciones asíncronas de base de datos y solicitudes concurrentes sin bloquear innecesariamente el procesamiento de solicitudes.

**2. Separación entre frontend y backend**

La interfaz React consume los servicios del backend mediante HTTP y WebSockets. Esta separación permite mantener la lógica de negocio en el servidor y la presentación en el cliente.

**3. Gestión del estado en el frontend**

Se utilizan herramientas con responsabilidades diferenciadas:

- TanStack Query administra los datos provenientes del servidor, sus consultas y su actualización.
- Zustand mantiene el estado global de la interfaz.

**4. Migraciones de base de datos**

Alembic permite versionar los cambios en el esquema de PostgreSQL y mantener un historial controlado de las modificaciones estructurales.

**5. Actualizaciones en tiempo real**

Los WebSockets permiten comunicar cambios relevantes a las pantallas abiertas, evitando depender exclusivamente de solicitudes HTTP periódicas.

**6. Sincronización de la tasa BCV**

El backend incorpora un planificador que sincroniza la tasa de cambio en horarios configurables mediante `BCV_SYNC_TIMES` y `BCV_TIMEZONE`.

La sincronización también se ejecuta al iniciar la API. Si ocurre un fallo, se realizan hasta cuatro reintentos con intervalos de 15 minutos. Se conserva la última tasa disponible y se evita sobrescribir una tasa introducida manualmente por el administrador durante el mismo día.

Las variables relacionadas con esta funcionalidad son:

| Variable | Descripción |
|---|---|
| `BCV_API_URL` | Fuente de datos de la tasa |
| `BCV_SYNC_TIMES` | Horarios de sincronización |
| `BCV_TIMEZONE` | Zona horaria del planificador |
| `BCV_JSON_PATH` | Ruta del valor dentro de la respuesta JSON |

Si `BCV_JSON_PATH` no está definido, el sistema intenta detectar automáticamente el valor. Para DolarAPI se utiliza el campo `promedio`.

## 4. Cómo verificar el proyecto

AURA incluye pruebas automatizadas para verificar el comportamiento del backend y los principales flujos de usuario del frontend.

### 4.1. Pruebas del backend

Desde el directorio `backend`:

```bash
pytest
```

El proyecto cuenta con **40 pruebas automatizadas** para verificar distintos comportamientos del backend.

### 4.2. Pruebas end-to-end del frontend

Desde el directorio `frontend`, instala las dependencias y el navegador Chromium utilizado por Playwright:

```bash
npm install
npx playwright install chromium
```

Ejecuta las pruebas:

```bash
npm run e2e
```

Las pruebas end-to-end permiten verificar los flujos de interacción de la aplicación desde la perspectiva del usuario.

### 4.3. Verificación funcional manual

Además de las pruebas automatizadas, se recomienda comprobar los siguientes escenarios:

- [ ] Iniciar sesión con un usuario administrador.
- [ ] Registrar y consultar clientes.
- [ ] Crear y consultar citas.
- [ ] Verificar las reglas de reprogramación de sesiones.
- [ ] Comprobar el límite de sesiones por tratamiento.
- [ ] Consultar y actualizar la tasa BCV.
- [ ] Comprobar que una tasa introducida manualmente no sea sobrescrita por la sincronización automática del mismo día.
- [ ] Verificar que los cambios relevantes se reflejen en las pantallas abiertas.
- [ ] Consultar los registros de auditoría.

### 4.4. Documentación de la API

Con el backend en ejecución, la documentación interactiva de FastAPI está disponible en:

```text
http://localhost:8000/api/docs
```

En el entorno Docker:

```text
http://localhost:8080/api/docs
```

Swagger permite consultar los endpoints disponibles, sus parámetros, esquemas de entrada y respuestas documentadas, además de probar las operaciones de la API.

## 5. Consideraciones operativas

### WebSockets y escalabilidad

El hub de WebSockets y el planificador de sincronización BCV se ejecutan dentro del proceso de la API.

Por este motivo, el despliegue está diseñado para utilizar un único worker. Para escalar horizontalmente sería necesario externalizar la comunicación en tiempo real mediante una solución como Redis Pub/Sub y garantizar que la tarea de sincronización BCV se ejecute desde un único proceso.

### Concurrencia en las reservas

Las operaciones de reserva deben considerar posibles solicitudes simultáneas. Para un despliegue con mayor concurrencia se recomienda incorporar mecanismos de bloqueo a nivel de base de datos, como `pg_advisory_xact_lock`, para proteger las operaciones que requieran exclusión mutua.

### Seguridad

El token de WebSocket se transmite mediante la cadena de consulta. Por ello, se debe evitar registrar las URL completas en los logs del proxy o del servidor, ya que podrían contener información sensible.

Las credenciales y claves de configuración deben mantenerse en variables de entorno y nunca publicarse en el repositorio.

## 6. Objetivo del proyecto

AURA es un proyecto de desarrollo full-stack orientado a resolver necesidades operativas reales mediante una aplicación web.

Su desarrollo permitió aplicar conocimientos de diseño de APIs REST, programación asíncrona, modelado relacional, gestión de estado en frontend, comunicación en tiempo real, automatización de pruebas y contenedorización.

