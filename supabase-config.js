// ===== SUPABASE CONFIGURATION =====
// Конфигурация для подключения к Supabase

// Конфигурация Supabase для проекта IGNITE
const SUPABASE_URL = 'https://jiplzufllwgvxqyxjbbr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppcGx6dWZsbHdndnhxeXhqYmJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM5OTk1MDAsImV4cCI6MjA2OTU3NTUwMH0.drXJ6kuPWMmyTLzmFfOo89YYghX6BXUVeX-r37xRbjg';

// Инициализация Supabase клиента
let supabase;

// Функция инициализации Supabase
function initializeSupabase() {
    if (typeof window.supabase !== 'undefined') {
        supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        console.log('✅ Supabase клиент инициализирован');
        return true;
    } else {
        console.error('❌ Библиотека Supabase не загружена');
        return false;
    }
}

// Пытаемся инициализировать сразу
if (!initializeSupabase()) {
    // Если не получилось, ждем загрузки DOM
    document.addEventListener('DOMContentLoaded', function() {
        if (!initializeSupabase()) {
            // Если все еще не получилось, создаем заглушку
            console.error('❌ Не удалось инициализировать Supabase');
            supabase = {
                from: () => {
                    throw new Error('Supabase не инициализирован. Проверьте подключение библиотеки.');
                }
            };
        }
    });
}

// ===== API ФУНКЦИИ =====

// Получение всех товаров
async function getProducts() {
  try {
    console.log('📡 Запрос товаров из Supabase...');
    
    const { data, error } = await supabase
      .from('products')
      .select(`
        *,
        product_parameters(*),
        available_diameters(diameter)
      `)
      .eq('is_active', true)
      .order('name');
    
    if (error) {
      console.error('❌ Ошибка Supabase:', error);
      throw error;
    }
    
    console.log('✅ Получено товаров:', data?.length || 0);
    // Подмена изображения для шлифованных труб при отсутствии прямого URL
    const normalized = (data || []).map(p => {
      const n = { ...p };
      const name = (n.name || '').toLowerCase();
      const looksImage = typeof n.image_url === 'string' && /(\.png|\.jpe?g|\.webp|\.gif)(\?.*)?$/i.test(n.image_url);
      if (!looksImage && (name.includes('шлифован'))) {
        n.image_url = 'https://i.postimg.cc/K16HfqW3/photo-2023-11-24-19-52-42-3.jpg';
      }
      return n;
    });
    return normalized;
  } catch (error) {
    console.error('❌ Ошибка получения товаров:', error);
    return [];
  }
}

// Получение товара по ID
async function getProductById(id) {
  try {
    const { data, error } = await supabase
      .from('products')
      .select(`
        *,
        categories(name),
        steel_types(name),
        surface_types(name),
        manufacturing_types(name),
        available_diameters(diameter),
        product_parameters(*)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Ошибка получения товара:', error);
    return null;
  }
}

// Получение диаметров для товара
async function getProductDiameters(productId) {
  try {
    const { data, error } = await supabase
      .from('available_diameters')
      .select('diameter')
      .eq('product_id', productId)
      .order('diameter');
    
    if (error) {
      console.error('❌ Ошибка получения диаметров:', error);
      throw error;
    }
    
    const diameters = data.map(item => item.diameter);
    console.log('📏 Диаметры для товара', productId, ':', diameters);
    return diameters;
  } catch (error) {
    console.error('❌ Ошибка получения диаметров:', error);
    // Возвращаем пустой список — только из БД, без хардкода
    return [];
  }
}

// Получение всех формул расчета
async function getPriceFormulas() {
  try {
    console.log('📡 Загружаем формулы из Supabase...');
    const { data, error } = await supabase
      .from('price_formulas')
      .select('*')
      .eq('is_active', true)
      .order('formula_name');
    
    if (error) {
      console.error('❌ Ошибка загрузки формул:', error);
      throw error;
    }
    
    console.log('✅ Загружено формул:', data?.length || 0);
    return data || [];
  } catch (error) {
    console.error('❌ Ошибка получения формул:', error);
    return [];
  }
}

// Получение коэффициентов материалов
async function getMaterialCoefficients() {
  try {
    console.log('📡 Загружаем коэффициенты материалов из Supabase...');
    const { data, error } = await supabase
      .from('material_coefficients')
      .select('*')
      .eq('is_active', true)
      .order('material_name');
    
    if (error) {
      console.error('❌ Ошибка загрузки коэффициентов:', error);
      throw error;
    }
    
    console.log('✅ Загружено коэффициентов:', data?.length || 0);
    return data || [];
  } catch (error) {
    console.error('❌ Ошибка получения коэффициентов:', error);
    return [];
  }
}

// Получение доступных толщин стенки (простой справочник значений в мм)
async function getThicknessOptions() {
  try {
    console.log('📡 Загружаем справочник толщин (мм) из Supabase...');
    const { data, error } = await supabase
      .from('thickness_options')
      .select('value_mm')
      .eq('is_active', true)
      .order('value_mm');

    if (error) {
      console.error('❌ Ошибка загрузки thickness_options:', error);
      throw error;
    }

    const options = (data || []).map(r => Number(r.value_mm)).filter(v => !isNaN(v));
    console.log('✅ Толщины (мм):', options);
    return options;
  } catch (error) {
    console.error('❌ Ошибка получения справочника толщин:', error);
    return [];
  }
}

// Получение толщин стенок
async function getWallThicknesses() {
  try {
    console.log('📡 Загружаем толщины стенок из Supabase...');
    const { data, error } = await supabase
      .from('wall_thickness')
      .select('*')
      .eq('is_active', true)
      .order('diameter_min');
    
    if (error) {
      console.error('❌ Ошибка загрузки толщин:', error);
      throw error;
    }
    
    console.log('✅ Загружено толщин стенок:', data?.length || 0);
    return data || [];
  } catch (error) {
    console.error('❌ Ошибка получения толщин:', error);
    return [];
  }
}

// Загрузка доступных толщин стенки для конкретного диаметра товара
async function getAvailableThicknesses(productId, diameter) {
  try {
    console.log(`📡 Загружаем доступные толщины для товара ${productId}, диаметр ${diameter}...`);
    const { data, error } = await supabase
      .from('product_wall_thickness')
      .select('*')
      .eq('product_id', productId)
      .eq('diameter_mm', diameter)
      .eq('is_active', true)
      .order('thickness_mm');
    
    if (error) {
      console.error('❌ Ошибка загрузки доступных толщин:', error);
      throw error;
    }
    
    console.log(`✅ Загружено доступных толщин: ${data?.length || 0}`);
    return data || [];
  } catch (error) {
    console.error('❌ Ошибка получения доступных толщин:', error);
    return [];
  }
}

// Расчет цены по формуле с данными из Supabase
async function calculatePrice(product, parameters) {
  const { price_formula_id, material_coefficient_id } = product;
  const { diameter, length, thread_length_1, thread_length_2 } = parameters;
  // t (толщина стенки) может прийти напрямую из формы
  const thicknessFromParams = (parameters && (parameters.t ?? parameters.wall_thickness)) != null
    ? Number(parameters.t ?? parameters.wall_thickness)
    : null;
  
  console.log('🔍 Расчет цены для:', { product, parameters });
  
  // Проверяем наличие необходимых параметров
  if (!diameter || !length) {
    console.error('❌ Отсутствуют обязательные параметры:', { diameter, length });
    return 0;
  }
  
  try {
    // 1. Получаем формулу из Supabase
    let formulaData = null;
    if (price_formula_id) {
      console.log('📡 Загружаем формулу из Supabase по ID...');
      const { data: formulaById, error: formulaByIdError } = await supabase
        .from('price_formulas')
        .select('*')
        .eq('id', price_formula_id)
        .eq('is_active', true)
        .single();
      if (!formulaByIdError && formulaById) {
        formulaData = formulaById;
        console.log('✅ Формула загружена по ID:', formulaById);
      } else if (formulaByIdError) {
        console.error('❌ Ошибка загрузки формулы по ID:', formulaByIdError);
      }
    }

    // Фоллбек: пытаемся получить формулу по типу из продукта
    if (!formulaData) {
      const formulaTypeFallback = product.price_formula || product.formula_type;
      if (formulaTypeFallback) {
        console.log('📡 Пытаемся подобрать формулу по типу:', formulaTypeFallback);
        const { data: formulasByType, error: formulasByTypeError } = await supabase
          .from('price_formulas')
          .select('*')
          .eq('formula_type', formulaTypeFallback)
          .eq('is_active', true)
          .limit(1);
        if (!formulasByTypeError && Array.isArray(formulasByType) && formulasByType.length > 0) {
          formulaData = formulasByType[0];
          console.log('✅ Найдена активная формула по типу:', formulaData);
        } else {
          console.error('❌ Формула по типу не найдена или ошибка:', formulasByTypeError);
        }
      }
    }

    if (!formulaData) {
      throw new Error('Формула расчета не найдена в БД');
    }
    
    // 3. Определяем толщину стенки: приоритет — выбранная пользователем t из селекта
    let wallThickness = null;
    if (typeof thicknessFromParams === 'number' && !isNaN(thicknessFromParams) && thicknessFromParams > 0) {
      wallThickness = thicknessFromParams;
      console.log('✅ Толщина стенки из формы:', wallThickness);
    } else {
      console.log('📡 Загружаем толщину стенки по диапазону из Supabase (fallback)...');
      // Правильная проверка попадания в диапазон: diameter_min <= diameter <= diameter_max
      {
        const { data: thicknessExact, error: thicknessExactError } = await supabase
          .from('wall_thickness')
          .select('thickness, thickness_percentage, diameter_min, diameter_max')
          .lte('diameter_min', diameter)
          .gte('diameter_max', diameter)
          .eq('is_active', true)
          .limit(1);
        if (!thicknessExactError && Array.isArray(thicknessExact) && thicknessExact.length > 0) {
          wallThickness = thicknessExact[0].thickness;
          console.log('✅ Толщина стенки по диапазону:', wallThickness, thicknessExact[0]);
        } else if (thicknessExactError) {
          console.error('❌ Ошибка загрузки толщины стенки:', thicknessExactError);
        }
      }

      // Фоллбек: берем ближайшую запись по diameter_min и считаем по проценту
      if (!wallThickness) {
        const { data: nearestThickness, error: nearestError } = await supabase
          .from('wall_thickness')
          .select('thickness, thickness_percentage, diameter_min')
          .lte('diameter_min', diameter)
          .eq('is_active', true)
          .order('diameter_min', { ascending: false })
          .limit(1);
        if (!nearestError && Array.isArray(nearestThickness) && nearestThickness.length > 0) {
          const percentage = Number(nearestThickness[0].thickness_percentage) || 10;
          wallThickness = Number((Number(diameter) * (percentage / 100)).toFixed(2));
          console.warn('⚠️ Точная толщина не найдена, использован процент от диаметра:', percentage, '=>', wallThickness);
        }
      }

      // Финальный фоллбек: 10% от диаметра, если в БД нет записей
      if (!wallThickness) {
        const defaultPct = 10;
        wallThickness = Number((Number(diameter) * (defaultPct / 100)).toFixed(2));
        console.warn('⚠️ Толщина стенки не найдена в БД, используем дефолт', defaultPct + '% =>', wallThickness);
      }
    }
    
    // 4. Получаем коэффициент материала из Supabase (без fallback)
    let materialCoefficient = null;
    if (material_coefficient_id) {
      console.log('📡 Загружаем коэффициент материала по ID...');
      const { data: materialById, error: materialByIdError } = await supabase
        .from('material_coefficients')
        .select('coefficient')
        .eq('id', material_coefficient_id)
        .eq('is_active', true)
        .single();
      if (!materialByIdError && materialById) {
        materialCoefficient = materialById.coefficient;
      } else if (materialByIdError) {
        console.error('❌ Ошибка загрузки коэффициента материала по ID:', materialByIdError);
      }
    }

    // Фоллбек: пытаемся подобрать коэффициент по типу стали товара
    if (materialCoefficient == null && product.steel_type_id) {
      console.log('📡 Пытаемся подобрать коэффициент по steel_type_id:', product.steel_type_id);
      const { data: materialBySteel, error: materialBySteelError } = await supabase
        .from('material_coefficients')
        .select('coefficient')
        .eq('steel_type_id', product.steel_type_id)
        .eq('is_active', true)
        .limit(1);
      if (!materialBySteelError && Array.isArray(materialBySteel) && materialBySteel.length > 0) {
        materialCoefficient = materialBySteel[0].coefficient;
      } else if (materialBySteelError) {
        console.error('❌ Ошибка подбора коэффициента по steel_type_id:', materialBySteelError);
      }
    }

    // Доп. фоллбек: по названию стали из связанной записи steel_types
    if (materialCoefficient == null && product.steel_types && product.steel_types.name) {
      console.log('📡 Пытаемся подобрать коэффициент по названию стали:', product.steel_types.name);
      const { data: materialByName, error: materialByNameError } = await supabase
        .from('material_coefficients')
        .select('coefficient')
        .eq('material_name', product.steel_types.name)
        .eq('is_active', true)
        .limit(1);
      if (!materialByNameError && Array.isArray(materialByName) && materialByName.length > 0) {
        materialCoefficient = materialByName[0].coefficient;
      } else if (materialByNameError) {
        console.error('❌ Ошибка подбора коэффициента по названию стали:', materialByNameError);
      }
    }

    // Безопасный дефолт, чтобы расчет не срывался
    if (materialCoefficient == null) {
      materialCoefficient = 1.0;
      console.warn('⚠️ Коэффициент материала не найден — использован дефолт 1.0');
    }
    console.log('✅ Коэффициент материала:', materialCoefficient);
    
    // 5. Применяем формулу из Supabase
    const { formula_type, coefficient, base_multiplier } = formulaData;
    console.log('🧮 Применяем формулу:', { formula_type, coefficient, base_multiplier });
    
    let result = 0;
    switch (formula_type) {
      case 'pipe_with_thread':
        // Цена=(0,0248 * (D(мм)-t(мм))*t(мм)*(L(мм)*0.001))*1200
        result = (0.0248 * (diameter - wallThickness) * wallThickness * (length * 0.001)) * 1200;
        break;
      
      case 'pipe_without_thread':
        // Цена=(0,0248 * (D(мм)-t(мм))*t(мм)*(L(мм)*0.001))*1000
        result = (0.0248 * (diameter - wallThickness) * wallThickness * (length * 0.001)) * 1000;
        break;
      
      case 'round':
        // Цена=(0,0062*D^2(мм)*(L(мм)*0.001))*1200
        result = (0.0062 * Math.pow(diameter, 2) * (length * 0.001)) * 1200;
        break;
      
      case 'hexagon':
        // Цена=(0,0069*D^2*(L(мм)*0.001)*1200
        result = (0.0069 * Math.pow(diameter, 2) * (length * 0.001)) * 1200;
        break;
      
      default:
        // Фоллбек на старые формулы, если тип не распознан
        console.warn('⚠️ Используем фоллбек формулу для типа:', formula_type);
        if (formula_type.includes('thread') || formula_type.includes('pipe')) {
          result = (base_multiplier * (diameter - wallThickness) * wallThickness * (length * 0.001)) * Number(coefficient || 1) * Number(materialCoefficient || 1);
        } else if (formula_type.includes('round') || formula_type.includes('hexagon')) {
          result = (base_multiplier * Math.pow(diameter, 2) * (length * 0.001)) * Number(coefficient || 1) * Number(materialCoefficient || 1);
        } else {
          console.error('❌ Неизвестная формула:', formula_type);
          return 0;
        }
    }
    
    console.log('💰 Итоговая цена:', result);
    return result;
    
  } catch (error) {
    console.error('❌ Ошибка расчета цены (только БД):', error);
    throw error;
  }
}

// Создание заказа (без авторизации)
async function createOrder(orderData) {
  try {
    // Убираем user_id для неавторизованных пользователей
    const orderDataWithoutUser = {
      ...orderData,
      user_id: null // Явно устанавливаем null для неавторизованных пользователей
    };
    
    console.log('📋 Создаем заказ без авторизации:', orderDataWithoutUser);
    
    const { data, error } = await supabase
      .from('orders')
      .insert([orderDataWithoutUser])
      .select()
      .single();
    
    if (error) {
      console.error('❌ Ошибка создания заказа:', error);
      throw error;
    }
    
    console.log('✅ Заказ создан успешно:', data);
    return data;
  } catch (error) {
    console.error('❌ Ошибка создания заказа:', error);
    throw error;
  }
}

// Добавление позиции в заказ
async function addOrderItem(orderItemData) {
  try {
    console.log('📦 Добавляем позицию в заказ:', orderItemData);
    
    const { data, error } = await supabase
      .from('order_items')
      .insert([orderItemData])
      .select()
      .single();
    
    if (error) {
      console.error('❌ Ошибка добавления позиции:', error);
      throw error;
    }
    
    console.log('✅ Позиция добавлена успешно:', data);
    return data;
  } catch (error) {
    console.error('❌ Ошибка добавления позиции:', error);
    throw error;
  }
}

// Получение заказов пользователя
async function getUserOrders() {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      console.log('⚠️ Пользователь не авторизован, возвращаем пустой массив');
      return [];
    }
    
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items(
          *,
          products(name, image_url)
        )
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('❌ Ошибка получения заказов:', error);
      throw error;
    }
    
    console.log('✅ Заказы получены:', data?.length || 0);
    return data || [];
  } catch (error) {
    console.error('❌ Ошибка получения заказов:', error);
    return [];
  }
}

// Экспорт функций
window.IGNITE_API = {
  getProducts,
  getProductById,
  getProductDiameters,
  getPriceFormulas,
  getMaterialCoefficients,
  getThicknessOptions,
  getWallThicknesses,
  getAvailableThicknesses,
  calculatePrice,
  createOrder,
  addOrderItem,
  getUserOrders,
  supabase
};

// Проверяем, что API экспортировался
console.log('🚀 IGNITE_API экспортирован:', {
  available: typeof window.IGNITE_API !== 'undefined',
  functions: Object.keys(window.IGNITE_API),
  createOrder: typeof window.IGNITE_API.createOrder === 'function'
});
