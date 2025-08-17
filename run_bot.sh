#!/bin/bash

# Скрипт для запуска Telegram бота уведомлений о заказах

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Запуск Telegram бота для уведомлений о заказах IGNITE${NC}"

# Проверяем наличие Python
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}❌ Python3 не найден. Установите Python 3.8+${NC}"
    exit 1
fi

# Проверяем версию Python
PYTHON_VERSION=$(python3 -c 'import sys; print(".".join(map(str, sys.version_info[:2])))')
REQUIRED_VERSION="3.8"

if [ "$(printf '%s\n' "$REQUIRED_VERSION" "$PYTHON_VERSION" | sort -V | head -n1)" != "$REQUIRED_VERSION" ]; then
    echo -e "${RED}❌ Требуется Python 3.8+, текущая версия: $PYTHON_VERSION${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Python версия: $PYTHON_VERSION${NC}"

# Проверяем наличие виртуального окружения
if [ ! -d "venv" ]; then
    echo -e "${YELLOW}📦 Создаем виртуальное окружение...${NC}"
    python3 -m venv venv
fi

# Активируем виртуальное окружение
echo -e "${YELLOW}🔧 Активируем виртуальное окружение...${NC}"
source venv/bin/activate

# Устанавливаем зависимости
echo -e "${YELLOW}📥 Устанавливаем зависимости...${NC}"
pip install -r requirements.txt

# Проверяем наличие .env файла
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}📝 Создаем файл .env с настройками...${NC}"
    cat > .env << EOF
# Настройки базы данных
DB_HOST=localhost
DB_PORT=5432
DB_NAME=postgres
DB_USER=postgres
DB_PASSWORD=your_password_here

# Настройки Telegram (заполните своими данными)
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here
EOF
    echo -e "${YELLOW}⚠️  Отредактируйте файл .env с вашими настройками${NC}"
    echo -e "${YELLOW}   Затем запустите скрипт снова${NC}"
    exit 1
fi

# Загружаем переменные окружения
echo -e "${YELLOW}📋 Загружаем настройки из .env...${NC}"
export $(cat .env | grep -v '^#' | xargs)

# Проверяем обязательные переменные
if [ -z "$DB_PASSWORD" ] || [ "$DB_PASSWORD" = "your_password_here" ]; then
    echo -e "${RED}❌ Установите пароль базы данных в файле .env${NC}"
    exit 1
fi

# Запускаем бота
echo -e "${GREEN}🚀 Запускаем Telegram бота...${NC}"
python3 telegram_bot.py

# Если бот завершился с ошибкой
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Бот завершился с ошибкой${NC}"
    echo -e "${YELLOW}📋 Проверьте логи в файле telegram_bot.log${NC}"
    exit 1
fi
