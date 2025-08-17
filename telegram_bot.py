#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Telegram Bot для уведомлений о заказах IGNITE
Автоматически отправляет уведомления при создании/обновлении заказов
"""

import os
import sys
import time
import json
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
import requests
from dataclasses import dataclass
from supabase import create_client, Client

# Настройка логирования
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('telegram_bot.log'),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)

@dataclass
class TelegramSettings:
    """Настройки Telegram бота"""
    bot_token: str
    chat_id: str
    is_active: bool = True

@dataclass
class Notification:
    """Уведомление для отправки"""
    id: int
    order_id: int
    message_text: str
    chat_id: str

class DatabaseManager:
    """Менеджер для работы с Supabase"""
    
    def __init__(self, supabase_url: str, supabase_key: str):
        self.supabase: Client = create_client(supabase_url, supabase_key)
        logger.info(f"✅ Supabase клиент инициализирован для {supabase_url}")
    
    def get_telegram_settings(self) -> Optional[TelegramSettings]:
        """Получение настроек Telegram из БД"""
        try:
            response = self.supabase.table('telegram_settings').select('*').eq('is_active', True).limit(1).execute()
            
            if response.data and len(response.data) > 0:
                settings = response.data[0]
                return TelegramSettings(
                    bot_token=settings['bot_token'],
                    chat_id=settings['chat_id'],
                    is_active=settings['is_active']
                )
            return None
                    
        except Exception as e:
            logger.error(f"Ошибка получения настроек Telegram: {e}")
            return None
    
    def get_pending_notifications(self) -> List[Notification]:
        """Получение неотправленных уведомлений"""
        try:
            # Получаем настройки Telegram
            settings = self.get_telegram_settings()
            if not settings:
                return []
            
            # Получаем неотправленные уведомления
            response = self.supabase.table('telegram_notifications')\
                .select('*')\
                .eq('status', 'pending')\
                .lt('retry_count', 3)\
                .order('created_at', desc=False)\
                .execute()
            
            notifications = []
            for item in response.data:
                notifications.append(Notification(
                    id=item['id'],
                    order_id=item['order_id'],
                    message_text=item['message_text'],
                    chat_id=settings.chat_id
                ))
            
            return notifications
                    
        except Exception as e:
            logger.error(f"Ошибка получения уведомлений: {e}")
            return []
    
    def update_notification_status(self, notification_id: int, status: str, 
                                 message_id: str = None, error_message: str = None) -> bool:
        """Обновление статуса уведомления"""
        try:
            update_data = {
                'status': status
            }
            
            if message_id:
                update_data['message_id'] = message_id
            if error_message:
                update_data['error_message'] = error_message
            if status == 'sent':
                update_data['sent_at'] = datetime.now().isoformat()
            elif status == 'failed':
                # Увеличиваем счетчик попыток
                response = self.supabase.table('telegram_notifications')\
                    .select('retry_count')\
                    .eq('id', notification_id)\
                    .single()\
                    .execute()
                
                if response.data:
                    current_retry = response.data.get('retry_count', 0)
                    update_data['retry_count'] = current_retry + 1
            
            response = self.supabase.table('telegram_notifications')\
                .update(update_data)\
                .eq('id', notification_id)\
                .execute()
            
            return len(response.data) > 0
                    
        except Exception as e:
            logger.error(f"Ошибка обновления статуса уведомления {notification_id}: {e}")
            return False
    
    def get_order_details(self, order_id: int) -> Optional[Dict]:
        """Получение деталей заказа с позициями"""
        try:
            # Получаем основной заказ
            order_response = self.supabase.table('orders')\
                .select('*')\
                .eq('id', order_id)\
                .single()\
                .execute()
            
            if not order_response.data:
                return None
            
            order = order_response.data
            
            # Получаем позиции заказа с деталями товаров
            items_response = self.supabase.table('order_items')\
                .select('*, products(name, image_url)')\
                .eq('order_id', order_id)\
                .execute()
            
            order['items'] = items_response.data or []
            
            return order
                    
        except Exception as e:
            logger.error(f"Ошибка получения деталей заказа {order_id}: {e}")
            return None

class TelegramBot:
    """Telegram бот для отправки уведомлений"""
    
    def __init__(self, settings: TelegramSettings):
        self.settings = settings
        self.base_url = f"https://api.telegram.org/bot{settings.bot_token}"
    
    def send_message(self, chat_id: str, text: str) -> Tuple[bool, str, Optional[str]]:
        """
        Отправка сообщения в Telegram
        
        Returns:
            Tuple[bool, str, Optional[str]]: (успех, сообщение, message_id или None)
        """
        try:
            url = f"{self.base_url}/sendMessage"
            data = {
                'chat_id': chat_id,
                'text': text,
                'parse_mode': 'HTML',
                'disable_web_page_preview': True
            }
            
            response = requests.post(url, json=data, timeout=10)
            response.raise_for_status()
            
            result = response.json()
            if result.get('ok'):
                message_id = str(result['result']['message_id'])
                logger.info(f"Сообщение отправлено успешно. ID: {message_id}")
                return True, "Сообщение отправлено", message_id
            else:
                error_msg = result.get('description', 'Неизвестная ошибка')
                logger.error(f"Ошибка отправки сообщения: {error_msg}")
                return False, error_msg, None
                
        except requests.exceptions.RequestException as e:
            error_msg = f"Ошибка сети: {e}"
            logger.error(error_msg)
            return False, error_msg, None
        except Exception as e:
            error_msg = f"Неожиданная ошибка: {e}"
            logger.error(error_msg)
            return False, error_msg, None
    
    def format_order_message(self, order_data: Dict) -> str:
        """Форматирование сообщения о заказе"""
        created_at = order_data['created_at']
        if isinstance(created_at, str):
            created_at = datetime.fromisoformat(created_at.replace('Z', '+00:00'))
        
        # Форматируем позиции заказа
        items_text = ""
        if order_data.get('items'):
            items_text = "\n📦 <b>Позиции заказа:</b>\n"
            for i, item in enumerate(order_data['items'], 1):
                product_name = item.get('products', {}).get('name', 'Неизвестный товар')
                quantity = item.get('quantity', 1)
                unit_price = item.get('unit_price', 0)
                total_price = item.get('total_price', 0)
                parameters = item.get('parameters', {})
                
                items_text += f"\n{i}. <b>{product_name}</b>\n"
                items_text += f"   Количество: {quantity} шт.\n"
                items_text += f"   Цена за единицу: {unit_price:,.2f} ₽\n"
                items_text += f"   Сумма: {total_price:,.2f} ₽\n"
                
                # Добавляем параметры товара
                if parameters:
                    items_text += "   Параметры:\n"
                    for param_name, param_value in parameters.items():
                        # Красиво форматируем названия параметров
                        display_name = self.format_parameter_name(param_name)
                        unit = self.get_parameter_unit(param_name)
                        items_text += f"     • {display_name}: {param_value} {unit}\n"
        
        message = f"""
🆕 <b>Новый заказ #{order_data['id']}</b>

👤 <b>Клиент:</b> {order_data['contact_name']}
📱 <b>Телефон:</b> {order_data['contact_phone']}
🏢 <b>Компания:</b> {order_data['contact_company'] or 'Не указана'}
📧 <b>Email:</b> {order_data['contact_email'] or 'Не указан'}

💰 <b>Сумма:</b> {order_data['total_amount']:,.2f} ₽
📦 <b>Количество позиций:</b> {order_data['total_items']}

📅 <b>Дата заказа:</b> {created_at.strftime('%d.%m.%Y %H:%M')}

💬 <b>Комментарий:</b>
{order_data['comment'] or 'Без комментария'}

🔗 <b>Статус:</b> {order_data['status']}{items_text}
        """.strip()
        
        return message
    
    def format_parameter_name(self, param_name: str) -> str:
        """Форматирование названия параметра"""
        param_names = {
            'diameter': 'Диаметр',
            'length': 'Длина',
            'thread_length_1': 'Длина резьбы 1',
            'thread_length_2': 'Длина резьбы 2',
            't': 'Толщина стенки',
            'wall_thickness': 'Толщина стенки'
        }
        return param_names.get(param_name, param_name)
    
    def get_parameter_unit(self, param_name: str) -> str:
        """Получение единицы измерения параметра"""
        units = {
            'diameter': 'мм',
            'length': 'мм',
            'thread_length_1': 'мм',
            'thread_length_2': 'мм',
            't': 'мм',
            'wall_thickness': 'мм'
        }
        return units.get(param_name, '')

class NotificationManager:
    """Менеджер уведомлений"""
    
    def __init__(self, db_manager: DatabaseManager, telegram_bot: TelegramBot):
        self.db_manager = db_manager
        self.telegram_bot = telegram_bot
    
    def process_notifications(self) -> int:
        """Обработка всех неотправленных уведомлений"""
        notifications = self.db_manager.get_pending_notifications()
        processed_count = 0
        
        logger.info(f"Найдено {len(notifications)} неотправленных уведомлений")
        
        for notification in notifications:
            try:
                success = self.process_single_notification(notification)
                if success:
                    processed_count += 1
                
                # Небольшая пауза между отправками
                time.sleep(1)
                
            except Exception as e:
                logger.error(f"Ошибка обработки уведомления {notification.id}: {e}")
                self.db_manager.update_notification_status(
                    notification.id, 'failed', error_message=str(e)
                )
        
        return processed_count
    
    def process_single_notification(self, notification: Notification) -> bool:
        """Обработка одного уведомления"""
        try:
            logger.info(f"Обрабатываем уведомление {notification.id} для заказа {notification.order_id}")
            
            # Получаем детали заказа для форматирования сообщения
            order_details = self.db_manager.get_order_details(notification.order_id)
            if order_details:
                message_text = self.telegram_bot.format_order_message(order_details)
            else:
                message_text = notification.message_text
            
            # Отправляем сообщение
            success, result_msg, message_id = self.telegram_bot.send_message(
                notification.chat_id, message_text
            )
            
            if success:
                # Обновляем статус на успешный
                self.db_manager.update_notification_status(
                    notification.id, 'sent', message_id
                )
                logger.info(f"Уведомление {notification.id} успешно отправлено")
                return True
            else:
                # Обновляем статус на неудачный
                self.db_manager.update_notification_status(
                    notification.id, 'failed', error_message=result_msg
                )
                logger.error(f"Не удалось отправить уведомление {notification.id}: {result_msg}")
                return False
                
        except Exception as e:
            logger.error(f"Ошибка обработки уведомления {notification.id}: {e}")
            self.db_manager.update_notification_status(
                notification.id, 'failed', error_message=str(e)
            )
            return False

def main():
    """Основная функция"""
    logger.info("🚀 Запуск Telegram бота для уведомлений о заказах")
    
    # Получение параметров подключения к Supabase
    supabase_url = os.getenv('SUPABASE_URL', 'https://jiplzufllwgvxqyxjbbr.supabase.co')
    supabase_key = os.getenv('SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppcGx6dWZsbHdndnhxeXhqYmJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM5OTk1MDAsImV4cCI6MjA2OTU3NTUwMH0.drXJ6kuPWMmyTLzmFfOo89YYghX6BXUVeX-r37xRbjg')
    
    try:
        # Инициализация менеджеров
        db_manager = DatabaseManager(supabase_url, supabase_key)
        
        # Получение настроек Telegram
        telegram_settings = db_manager.get_telegram_settings()
        if not telegram_settings:
            logger.error("❌ Не удалось получить настройки Telegram из БД")
            return
        
        if not telegram_settings.is_active:
            logger.info("ℹ️ Telegram уведомления отключены")
            return
        
        logger.info(f"✅ Настройки Telegram получены. Chat ID: {telegram_settings.chat_id}")
        
        # Инициализация бота
        telegram_bot = TelegramBot(telegram_settings)
        
        # Инициализация менеджера уведомлений
        notification_manager = NotificationManager(db_manager, telegram_bot)
        
        logger.info("🔄 Бот запущен в режиме постоянной работы. Проверяем новые заказы каждые 10 секунд...")
        logger.info("⏹️ Для остановки нажми Ctrl+C")
        
        # Бесконечный цикл проверки новых заказов
        while True:
            try:
                # Обработка уведомлений
                processed_count = notification_manager.process_notifications()
                if processed_count > 0:
                    logger.info(f"✅ Обработано {processed_count} уведомлений")
                else:
                    logger.info("⏳ Новых уведомлений нет, ждем...")
                
                # Пауза перед следующей проверкой (10 секунд)
                time.sleep(10)
                
            except KeyboardInterrupt:
                logger.info("🛑 Получен сигнал остановки. Завершаем работу...")
                break
            except Exception as e:
                logger.error(f"❌ Ошибка в цикле проверки: {e}")
                logger.info("🔄 Повторяем через 30 секунд...")
                time.sleep(30)
        
        logger.info("👋 Бот остановлен")
        
    except Exception as e:
        logger.error(f"❌ Критическая ошибка: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
