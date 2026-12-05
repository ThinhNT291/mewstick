using CommunityToolkit.Mvvm.ComponentModel;

namespace Mewstick.Models;

/// <summary>Một mục trong thanh điều hướng (thanh bên trái / thanh dưới).</summary>
public partial class NavItem : ObservableObject
{
    public NavItem(int index, string title, string iconData)
    {
        Index = index;
        Title = title;
        IconData = iconData;
    }

    public int Index { get; }
    public string Title { get; }

    /// <summary>Path data (khung 24x24) của biểu tượng.</summary>
    public string IconData { get; }

    [ObservableProperty]
    private bool isSelected;
}
