using System.Globalization;
using System.Windows.Data;

namespace Mewstick.Converters;

/// <summary>True khi cửa sổ đủ rộng để hiện thanh điều hướng bên trái (ngược lại dùng thanh dưới).</summary>
public class WideWidthConverter : IValueConverter
{
    private const double Threshold = 560;

    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
        => value is double width && width >= Threshold;

    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture)
        => throw new NotSupportedException();
}
